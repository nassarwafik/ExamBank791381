// Teacher C# lab (docs/enterprise-teacher-csharp-lab-spike.md) — compile and run ONE C# program inside the browser (Roslyn on .NET WebAssembly),
// the same way the Runner's csharp@1 worker does on the server: the worker's implicit usings, nullable enabled, the latest language
// version, and the book's wrap rule (a source without a class gets `public class Program { ` on its FIRST line and `}` after its last,
// so a compiler line number is the writer's own line number). Output goes to strings via Console.SetOut / SetError.
// INPUT: Console.In / SetIn are not supported on the browser runtime (CA1416; they throw PlatformNotSupported there), so the
// program's own Console.ReadLine / Console.Read / Console.In uses are rebound — with Roslyn's semantic model, replaced IN PLACE on the
// same line — to an injected reader (__LabStdin) that holds the input. Line numbers are unchanged.
// COURSE LIBRARY: a book written against its own classes («مبنى المعطيات»: Node, Node<T>, BinNode<T>, Stack<T>, Queue<T> —
// scripts/ds-course/unit4/Unit4.cs) passes them as `library`; they compile as a separate file of the same program (global namespace,
// so `Stack<int>` is the book's stack, found before System.Collections.Generic), minus every class the writer declares (same name
// and type-parameter count), exactly as the server's course-library.js does for the Runner.
// Teacher-only by owner decision; this file is measured in CI and is not part of the web app.
using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.Loader;
using System.Runtime.InteropServices.JavaScript;
using System.Text.Json.Nodes;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Text;

public static partial class Lab
{
    // runner/workers/csharp/GlobalUsings.cs, verbatim
    const string GlobalUsings = @"global using global::System;
global using global::System.Collections.Generic;
global using global::System.IO;
global using global::System.Linq;
global using global::System.Net.Http;
global using global::System.Threading;
global using global::System.Threading.Tasks;
";
    // The injected input reader. Same assembly as the program; set by reflection before Main runs.
    const string StdinShim = @"internal static class __LabStdin
{
    public static global::System.IO.TextReader In = global::System.IO.TextReader.Null;
    public static bool Waiting;   // L3: the program asked for a line not yet typed (an interactive run only; always false otherwise)
    public static string? ReadLine() => In.ReadLine();
    public static int Read() => In.Read();
}
";
    static readonly CSharpParseOptions ParseOptions = new CSharpParseOptions(LanguageVersion.Latest);
    static readonly Regex DeclaresClass = new Regex(@"\bclass\s+[A-Za-z_]", RegexOptions.CultureInvariant);

    const string WrapPrefix = "public class Program { ";
    static string Wrap(string source) => DeclaresClass.IsMatch(source) ? source : WrapPrefix + source + "\n}\n";

    static readonly SyntaxTree UsingsTree = CSharpSyntaxTree.ParseText(GlobalUsings, ParseOptions, "GlobalUsings.cs");
    static readonly SyntaxTree ShimTree = CSharpSyntaxTree.ParseText(StdinShim, ParseOptions, "LabStdin.cs");
    // concurrentBuild: false — the browser runtime is single-threaded: Roslyn's default parallel build waits on worker tasks, which
    // throws "Cannot wait on monitors on this runtime" (CI run 45115490788, the first program).
    static readonly CSharpCompilationOptions Options = new CSharpCompilationOptions(OutputKind.ConsoleApplication,
        optimizationLevel: OptimizationLevel.Release, nullableContextOptions: NullableContextOptions.Enable, concurrentBuild: false);

    static CSharpCompilation Compile(SyntaxTree program, SyntaxTree? library) =>
        CSharpCompilation.Create("TeacherProgram", library == null ? new[] { UsingsTree, ShimTree, program } : new[] { UsingsTree, ShimTree, program, library },
            Basic.Reference.Assemblies.Net100.References.All, Options);

    /// <summary>
    /// Visual lab V6 (docs/enterprise-csharp-visual-lab-plan.md §14) — the libraries the trimmed download keeps WHOLE (CSharpLab.csproj's
    /// TrimmerRootAssembly list of implementation libraries; tools/csharp-lab/trimming.test.mjs keeps the two lists equal). A program may
    /// use only types that live in them: every other library is left out of the download or cut to what Roslyn and the lab need.
    /// </summary>
    internal static readonly HashSet<string> KeptWhole = new HashSet<string>
    {
        "System.Private.CoreLib", "System.Runtime", "System.Console", "System.Collections", "System.Collections.Concurrent",
        "System.Collections.NonGeneric", "System.Collections.Specialized", "System.Linq", "System.Memory", "System.ObjectModel",
        "System.Runtime.Numerics", "System.Text.RegularExpressions",
    };

    /// <summary>
    /// The first type the compiled program references that this lab cannot vouch for (null when every one can): read from the
    /// program's own metadata (every type reference, the compiler's own included), each resolved as the runtime resolves it (type
    /// forwarding included) — a type that does not resolve, or resolves into a library not kept whole, is refused BEFORE the program
    /// runs, as a compile error (LAB0001). So a program never fails half-way for a library the download left out.
    /// </summary>
    internal static string? Unavailable(byte[] image)
    {
        using var pe = new System.Reflection.PortableExecutable.PEReader(new MemoryStream(image));
        var md = System.Reflection.Metadata.PEReaderExtensions.GetMetadataReader(pe);
        foreach (var handle in md.TypeReferences)
        {
            var tr = md.GetTypeReference(handle);
            if (tr.ResolutionScope.Kind != System.Reflection.Metadata.HandleKind.AssemblyReference) continue;   // nested: its outer type is checked
            var asm = md.GetString(md.GetAssemblyReference((System.Reflection.Metadata.AssemblyReferenceHandle)tr.ResolutionScope).Name);
            var ns = md.GetString(tr.Namespace);
            var name = (ns.Length > 0 ? ns + "." : "") + md.GetString(tr.Name);
            Type? type;
            try { type = Type.GetType(name + ", " + asm, throwOnError: false); } catch { type = null; }
            if (type == null || !KeptWhole.Contains(type.Assembly.GetName().Name ?? "")) return name;
        }
        return null;
    }
    internal static string UnavailableMessage(string type) =>
        "Program.cs: error LAB0001: '" + type + "' is not part of the C# lab on this device (its library is left out of the download). " +
        "Run this program on the server (the Runner).";

    static string TypeKey(TypeDeclarationSyntax t) => t.Identifier.Text + "/" + (t.TypeParameterList?.Parameters.Count ?? 0);

    /// <summary>The course library minus every type the writer declares (null when nothing is left or there is no library).</summary>
    static SyntaxTree? LibraryFor(string? library, SyntaxTree program)
    {
        if (string.IsNullOrWhiteSpace(library)) return null;
        var own = new HashSet<string>(program.GetRoot().DescendantNodes().OfType<TypeDeclarationSyntax>().Select(TypeKey));
        var tree = CSharpSyntaxTree.ParseText(library, ParseOptions, "CourseLibrary.cs");
        var root = tree.GetRoot();
        var drop = root.DescendantNodes().OfType<TypeDeclarationSyntax>().Where(t => t.Parent is CompilationUnitSyntax && own.Contains(TypeKey(t))).ToList();
        if (drop.Count > 0) root = root.RemoveNodes(drop, SyntaxRemoveOptions.KeepNoTrivia)!;
        return root.DescendantNodes().OfType<TypeDeclarationSyntax>().Any() ? tree.WithRootAndOptions(root, ParseOptions) : null;
    }

    static readonly HashSet<string> StdinMembers = new HashSet<string> { "ReadLine", "Read", "In" };

    /// <summary>Console.ReadLine / Read / In → __LabStdin.*, replaced in place (same line). Binding decides, not the spelling.</summary>
    static SyntaxTree RedirectStdin(SyntaxTree program, SyntaxTree? library)
    {
        var model = Compile(program, library).GetSemanticModel(program);
        var changes = new List<TextChange>();
        foreach (var node in program.GetRoot().DescendantNodes())
        {
            ExpressionSyntax? target = node switch
            {
                MemberAccessExpressionSyntax m => m,
                IdentifierNameSyntax id when !(id.Parent is MemberAccessExpressionSyntax pm && pm.Name == id) => id,   // `using static System.Console;`
                _ => null,
            };
            if (target == null) continue;
            var symbol = model.GetSymbolInfo(target).Symbol ?? model.GetSymbolInfo(target).CandidateSymbols.FirstOrDefault();
            if (symbol == null || !StdinMembers.Contains(symbol.Name) || symbol.ContainingType?.ToDisplayString() != "System.Console") continue;
            changes.Add(new TextChange(target.Span, "global::__LabStdin." + symbol.Name));
        }
        if (changes.Count == 0) return program;
        return program.WithChangedText(program.GetText().WithChanges(changes));
    }

    [JSExport]
    internal static string Run(string source, string stdin, string library)
    {
        var total = Stopwatch.StartNew();
        var parsed = CSharpSyntaxTree.ParseText(Wrap(source), ParseOptions, "Program.cs");
        var lib = LibraryFor(library, parsed);
        var program = RedirectStdin(parsed, lib);
        var compilation = Compile(program, lib);
        using var pe = new MemoryStream();
        var emit = compilation.Emit(pe);
        var compileMs = total.ElapsedMilliseconds;
        if (!emit.Success)
        {
            var errors = emit.Diagnostics.Where(d => d.Severity == DiagnosticSeverity.Error).Select(d => d.ToString());
            return Result("compile-error", "", string.Join("\n", errors), compileMs, 0);
        }

        var image = pe.ToArray();
        if (Unavailable(image) is string missing) return Result("compile-error", "", UnavailableMessage(missing), compileMs, 0);
        var assembly = Assembly.Load(image);
        var entry = assembly.EntryPoint;
        if (entry == null) return Result("compile-error", "", "No Main method.", compileMs, 0);
        var stdout = new CappedWriter(OutputCapChars);
        var stderr = new CappedWriter(OutputCapChars);
        var (oldOut, oldErr) = (Console.Out, Console.Error);
        // CE6d (docs/enterprise-csharp-editor-review-ce.md §16): the program's input through a reader that COUNTS how it is used (the
        // program sees an ordinary TextReader; nothing about the run changes) — reported as "input", never part of a mark
        var input = new CountingReader(stdin ?? "");
        assembly.GetType("__LabStdin")?.GetField("In", BindingFlags.Public | BindingFlags.Static)?.SetValue(null, input);
        Console.SetOut(stdout);
        Console.SetError(stderr);
        var status = "success";
        string? leftOut = null;
        var run = Stopwatch.StartNew();
        try
        {
            entry.Invoke(null, entry.GetParameters().Length == 0 ? null : new object[] { Array.Empty<string>() });
        }
        catch (TargetInvocationException e) when (e.InnerException is OutputLimitException)
        {
            status = "output-limit";
        }
        catch (TargetInvocationException e)
        {
            status = "runtime-error";
            if (LeftOut(e.InnerException ?? e)) leftOut = LeftOutMessage;
            stderr.WriteLine((e.InnerException ?? e).ToString());
        }
        finally
        {
            Console.SetOut(oldOut);
            Console.SetError(oldErr);
        }
        // the marker goes FIRST, so no cap on the error text can cut it off
        return Result(status, stdout.ToString(), (leftOut == null ? "" : leftOut + "\n") + stderr.ToString(), compileMs, run.ElapsedMilliseconds, input.Report());
    }

    /// <summary>
    /// L3 (docs/enterprise-csharp-lab-live-plan.md §4; owner decisions 2026-12-10) — the INTERACTIVE console, by replay. The program runs
    /// from its start with the lines typed so far; when it asks for a line past the last one it is stopped there (an internal signal,
    /// never an error: the program's own catch clauses are given a filter that lets it through) and the answer is «awaiting-input»
    /// with what it printed up to that moment. The page shows an input line, and the next line typed runs it again from its start with
    /// one line more. Compiled ONCE per program (the last image is kept here), so a replay only loads and runs. Each replay loads the
    /// program into its own collectible load context, unloaded after the run (where the runtime cannot, it falls back to a plain load;
    /// the lab's bridge also replaces this runtime after a fixed number of replays, so memory stays bounded either way).
    /// Same isolation, limits and time-out as a run. Practice only: never in an exam, never for grading.
    /// </summary>
    [JSExport]
    internal static string Interactive(string source, string stdin, string library)
    {
        var total = Stopwatch.StartNew();
        var key = source + "\u0000" + library;
        long compileMs = 0;
        if (replayKey != key || replayImage == null)
        {
            replayKey = null; replayImage = null;
            var parsed = CSharpSyntaxTree.ParseText(Wrap(source), ParseOptions, "Program.cs");
            var lib = LibraryFor(library, parsed);
            var program = RedirectStdin(parsed, lib);
            // the errors are those of the program as written (a run's); the catch filters are added only to a program that compiles
            var errors = Compile(program, lib).GetDiagnostics().Where(d => d.Severity == DiagnosticSeverity.Error).Select(d => d.ToString()).ToList();
            if (errors.Count > 0) return Result("compile-error", "", string.Join("\n", errors), total.ElapsedMilliseconds, 0);
            using var pe = new MemoryStream();
            var emit = Compile(LetWaitingThrough(program), lib).Emit(pe);
            compileMs = total.ElapsedMilliseconds;
            if (!emit.Success)
            {
                var failed = emit.Diagnostics.Where(d => d.Severity == DiagnosticSeverity.Error).Select(d => d.ToString());
                return Result("compile-error", "", string.Join("\n", failed), compileMs, 0);
            }
            var image = pe.ToArray();
            if (Unavailable(image) is string missing) return Result("compile-error", "", UnavailableMessage(missing), compileMs, 0);
            replayKey = key; replayImage = image;
        }
        var bytes = replayImage!;

        AssemblyLoadContext? context = null;
        Assembly assembly;
        try { context = new AssemblyLoadContext("lab-replay", isCollectible: true); assembly = context.LoadFromStream(new MemoryStream(bytes)); }
        catch (Exception) { context = null; assembly = Assembly.Load(bytes); }
        try
        {
            var entry = assembly.EntryPoint;
            if (entry == null) return Result("compile-error", "", "No Main method.", compileMs, 0);
            var stdout = new CappedWriter(OutputCapChars);
            var stderr = new CappedWriter(OutputCapChars);
            var shim = assembly.GetType("__LabStdin");
            var input = new ReplayReader(stdin ?? "", stdout, stderr, shim?.GetField("Waiting", BindingFlags.Public | BindingFlags.Static));
            shim?.GetField("In", BindingFlags.Public | BindingFlags.Static)?.SetValue(null, input);
            var (oldOut, oldErr) = (Console.Out, Console.Error);
            Console.SetOut(stdout);
            Console.SetError(stderr);
            var status = "success";
            string? leftOut = null;
            var run = Stopwatch.StartNew();
            try
            {
                entry.Invoke(null, entry.GetParameters().Length == 0 ? null : new object[] { Array.Empty<string>() });
            }
            catch (TargetInvocationException) when (input.Waiting) { /* stopped where it waits for a line: not an error */ }
            catch (TargetInvocationException e) when (e.InnerException is OutputLimitException)
            {
                status = "output-limit";
            }
            catch (TargetInvocationException e)
            {
                status = "runtime-error";
                if (LeftOut(e.InnerException ?? e)) leftOut = LeftOutMessage;
                stderr.WriteLine((e.InnerException ?? e).ToString());
            }
            finally
            {
                Console.SetOut(oldOut);
                Console.SetError(oldErr);
            }
            // asked for a line not typed yet: what it printed up to that moment, nothing after (a finally block of the program)
            if (input.Waiting)
                return Result("awaiting-input", stdout.GetStringBuilder().ToString(0, input.OutAt), stderr.GetStringBuilder().ToString(0, input.ErrAt), compileMs, run.ElapsedMilliseconds, input.Report());
            return Result(status, stdout.ToString(), (leftOut == null ? "" : leftOut + "\n") + stderr.ToString(), compileMs, run.ElapsedMilliseconds, input.Report());
        }
        finally
        {
            if (context != null) { try { context.Unload(); } catch (Exception) { /* kept: the bridge replaces the runtime after its replays */ } }
        }
    }

    static string? replayKey;
    static byte[]? replayImage;

    /// <summary>
    /// L3: every catch clause OF THE PROGRAM lets the «waiting for a line» signal through — `catch (E e)` gets
    /// `when (!global::__LabStdin.Waiting)`, a filter it has already is kept after it — so a loop that retries on any error
    /// (`while (true) { try { n = int.Parse(Console.ReadLine()); break; } catch { } }`) stops at the line it waits for. Same line.
    /// </summary>
    static SyntaxTree LetWaitingThrough(SyntaxTree program)
    {
        var changes = new List<TextChange>();
        foreach (var c in program.GetRoot().DescendantNodes().OfType<CatchClauseSyntax>())
        {
            if (c.Filter != null)
                changes.Add(new TextChange(c.Filter.FilterExpression.Span, "!global::__LabStdin.Waiting && (" + c.Filter.FilterExpression.ToString() + ")"));
            else
                changes.Add(new TextChange(new TextSpan((c.Declaration?.Span ?? c.CatchKeyword.Span).End, 0), " when (!global::__LabStdin.Waiting)"));
        }
        return changes.Count == 0 ? program : program.WithChangedText(program.GetText().WithChanges(changes));
    }

    sealed class AwaitingInputException : Exception { }

    /// <summary>
    /// L3: the lines typed so far. A line asked for past the last one marks the program as waiting (the shim's flag, which its catch
    /// clauses read), notes how much it had printed, and stops it. `at`: how much had been printed when each line was read — the page
    /// shows each typed line there, as a terminal echoes it.
    /// </summary>
    internal sealed class ReplayReader : TextReader
    {
        readonly StringReader inner;
        readonly StringWriter output, errors;
        readonly FieldInfo? flag;
        readonly int given;
        readonly JsonArray at = new JsonArray();
        int linesRead;
        bool chars;
        public bool Waiting { get; private set; }
        public int OutAt { get; private set; }
        public int ErrAt { get; private set; }
        public ReplayReader(string text, StringWriter output, StringWriter errors, FieldInfo? flag)
        {
            inner = new StringReader(text);
            using var count = new StringReader(text);
            while (count.ReadLine() != null) given++;
            (this.output, this.errors, this.flag) = (output, errors, flag);
        }
        Exception Wait()
        {
            if (!Waiting)
            {
                Waiting = true;
                OutAt = output.GetStringBuilder().Length;
                ErrAt = errors.GetStringBuilder().Length;
                flag?.SetValue(null, true);
            }
            return new AwaitingInputException();
        }
        public override string? ReadLine()
        {
            if (Waiting) throw Wait();
            var line = inner.ReadLine();
            if (line == null) throw Wait();
            linesRead++;
            at.Add((JsonNode)JsonValue.Create(output.GetStringBuilder().Length));   // not Add<T>: the trimmed lab has no reflection metadata for it
            return line;
        }
        public override int Read()
        {
            if (Waiting) throw Wait();
            chars = true;
            if (inner.Peek() == -1) throw Wait();
            return inner.Read();
        }
        public override int Read(char[] buffer, int index, int count) { chars = true; return inner.Read(buffer, index, count); }
        public override string ReadToEnd() { chars = true; return inner.ReadToEnd(); }
        public override int Peek() => inner.Peek();
        public JsonObject Report() => new JsonObject { ["lines"] = given, ["read"] = linesRead, ["missed"] = 0, ["chars"] = chars, ["at"] = at };
    }

    /// <summary>
    /// CE6d — the program's input, counted as the program reads it: the lines given (as ReadLine would split them), the lines it read,
    /// the times it asked for a line past the last one (ReadLine gave null), and whether it read characters (Read / ReadToEnd / a
    /// block: then «lines read» says nothing exact). Presentation only: the API never sees it (the app's result normaliser drops it).
    /// </summary>
    internal sealed class CountingReader : TextReader
    {
        readonly StringReader inner;
        readonly int given;
        int linesRead, linesMissed;
        bool chars;
        public CountingReader(string text)
        {
            inner = new StringReader(text);
            using var count = new StringReader(text);
            while (count.ReadLine() != null) given++;
        }
        public override string? ReadLine() { var line = inner.ReadLine(); if (line == null) linesMissed++; else linesRead++; return line; }
        public override int Read() { chars = true; return inner.Read(); }
        public override int Read(char[] buffer, int index, int count) { chars = true; return inner.Read(buffer, index, count); }
        public override string ReadToEnd() { chars = true; return inner.ReadToEnd(); }
        public override int Peek() => inner.Peek();
        public JsonObject Report() => new JsonObject { ["lines"] = given, ["read"] = linesRead, ["missed"] = linesMissed, ["chars"] = chars };
    }

    /// <summary>
    /// V6: a run that failed for a library the trimmed download left out — reached past the compile-time check (Unavailable), by
    /// reflection. Not the program's fault: the error then says «PlatformNotSupported» first, which teacher-device grading already
    /// refuses as evidence the device cannot vouch for (api/src/lib/coding/device-grading.js BROWSER_LIMIT → teacher review).
    /// </summary>
    internal static bool LeftOut(Exception x) =>
        x is TypeLoadException || x is MissingMemberException || x is FileLoadException
        || x is FileNotFoundException f && f.Message.Contains("assembly", StringComparison.OrdinalIgnoreCase);
    internal const string LeftOutMessage = "PlatformNotSupportedException: LAB0002: the program needs a library the C# lab on this device leaves out of " +
        "its download. Run it on the server (the Runner).";

    // The Runner's practice output limit (16 KB); a print loop stops here instead of filling the page's memory.
    const int OutputCapChars = 16 * 1024;

    sealed class OutputLimitException : Exception { }

    /// <summary>A StringWriter that refuses to grow past its cap (throws OutputLimitException inside the program).</summary>
    sealed class CappedWriter : StringWriter
    {
        readonly int cap;
        public CappedWriter(int cap) { this.cap = cap; }
        void Room(int more) { if (GetStringBuilder().Length + more > cap) throw new OutputLimitException(); }
        public override void Write(char value) { Room(1); base.Write(value); }
        public override void Write(string? value) { Room(value?.Length ?? 0); base.Write(value); }
        public override void Write(char[] buffer, int index, int count) { Room(count); base.Write(buffer, index, count); }
    }

    /// <summary>
    /// L4 (docs/enterprise-csharp-lab-live-plan.md §3; owner decisions 2026-12-10) — COMPLETION in the C# studio (never an exam, never
    /// grading): the names the compiler itself sees at the writer's place (1-based line and column of the program as written), from
    /// the semantic model Run already builds — after «x.» the members of x's type (static ones after a type's name, the types of a
    /// namespace after its name), otherwise the names in scope that begin as the word being typed. Names and their kind only: no
    /// snippet, no line written, no code generated; nothing inside a comment or a literal. Never emitted, loaded or run.
    /// </summary>
    [JSExport]
    internal static string Complete(string source, string library, int line, int column)
    {
        var total = Stopwatch.StartNew();
        var items = new JsonArray();
        string Answer() => new JsonObject { ["status"] = "success", ["items"] = items, ["compileMs"] = total.ElapsedMilliseconds }.ToJsonString();
        var wrapped = Wrap(source);
        var parsed = CSharpSyntaxTree.ParseText(wrapped, ParseOptions, "Program.cs");
        var text = parsed.GetText();
        if (line < 1 || line > text.Lines.Count || column < 1) return Answer();
        var row = text.Lines[line - 1];
        var at = (line == 1 && !ReferenceEquals(wrapped, source) ? WrapPrefix.Length : 0) + column - 1;
        if (at > row.End - row.Start) return Answer();
        var position = row.Start + at;
        var root = parsed.GetRoot();
        if (position > 0 && InsideCommentOrLiteral(root, position)) return Answer();

        var lib = LibraryFor(library, parsed);
        var model = Compile(parsed, lib).GetSemanticModel(parsed);
        var before = position > 0 ? root.FindToken(position - 1) : default;
        var word = before.IsKind(SyntaxKind.IdentifierToken) && before.Span.End == position ? before.ValueText : "";
        var dot = word.Length > 0 ? before.GetPreviousToken() : before;
        ExpressionSyntax? left = null;
        if (dot.IsKind(SyntaxKind.DotToken) && dot.Span.End <= position)
            left = dot.Parent switch { MemberAccessExpressionSyntax m => m.Expression, QualifiedNameSyntax q => q.Left, _ => null };

        IEnumerable<ISymbol> found;
        if (left != null)
        {
            var named = model.GetSymbolInfo(left).Symbol;
            if (named is INamespaceSymbol ns) found = model.LookupNamespacesAndTypes(position, ns);
            else if (named is ITypeSymbol t) found = model.LookupStaticMembers(position, t);
            else
            {
                var type = model.GetTypeInfo(left).Type;
                found = type == null || type.TypeKind == TypeKind.Error ? Enumerable.Empty<ISymbol>()
                    : model.LookupSymbols(position, type, includeReducedExtensionMethods: true).Where(x => !x.IsStatic || x is IMethodSymbol { MethodKind: MethodKind.ReducedExtension });
            }
        }
        else found = model.LookupSymbols(position).Where(x => word.Length == 0 || x.Name.StartsWith(word.Substring(0, 1), StringComparison.OrdinalIgnoreCase));

        foreach (var g in found.Where(Offered).GroupBy(x => x.Name).Select(g => g.ToList()).OrderBy(g => Rank(g[0])).ThenBy(g => g[0].Name, StringComparer.Ordinal).Take(CompleteMax))
        {
            var first = g[0];
            var detail = first.ToDisplayString(SymbolDisplayFormat.MinimallyQualifiedFormat) + (g.Count > 1 ? " (+" + (g.Count - 1) + ")" : "");
            items.Add((JsonNode)new JsonObject { ["label"] = first.Name, ["kind"] = KindOf(first), ["detail"] = detail.Length > 200 ? detail.Substring(0, 200) : detail });
        }
        return Answer();
    }

    const int CompleteMax = 300;

    static bool InsideCommentOrLiteral(SyntaxNode root, int position)
    {
        var trivia = root.FindTrivia(position - 1);
        if ((trivia.IsKind(SyntaxKind.SingleLineCommentTrivia) || trivia.IsKind(SyntaxKind.SingleLineDocumentationCommentTrivia)) && trivia.SpanStart < position && position <= trivia.Span.End) return true;
        if ((trivia.IsKind(SyntaxKind.MultiLineCommentTrivia) || trivia.IsKind(SyntaxKind.MultiLineDocumentationCommentTrivia)) && trivia.SpanStart < position
            && (position < trivia.Span.End || !trivia.ToString().EndsWith("*/", StringComparison.Ordinal))) return true;
        var token = root.FindToken(position - 1);
        var literal = token.IsKind(SyntaxKind.StringLiteralToken) || token.IsKind(SyntaxKind.CharacterLiteralToken) || token.IsKind(SyntaxKind.InterpolatedStringTextToken)
            || token.IsKind(SyntaxKind.SingleLineRawStringLiteralToken) || token.IsKind(SyntaxKind.MultiLineRawStringLiteralToken) || token.IsKind(SyntaxKind.Utf8StringLiteralToken);
        if (!literal || token.SpanStart >= position) return false;
        if (position < token.Span.End) return true;
        var t = token.Text;   // at its end: inside only while it is not closed yet
        return t.Length < 2 || !(t.EndsWith("\"", StringComparison.Ordinal) || t.EndsWith("'", StringComparison.Ordinal));
    }

    /// <summary>What completion may offer: a name the writer can type here — never a constructor, an accessor, an operator, a name the
    /// compiler made, or the lab's own input reader.</summary>
    static bool Offered(ISymbol x) =>
        x.CanBeReferencedByName && !x.IsImplicitlyDeclared && !x.Name.StartsWith("__Lab", StringComparison.Ordinal)
        && (x is not IMethodSymbol m || m.MethodKind == MethodKind.Ordinary || m.MethodKind == MethodKind.ReducedExtension || m.MethodKind == MethodKind.LocalFunction);

    static int Rank(ISymbol x) => x switch { ILocalSymbol or IParameterSymbol or IRangeVariableSymbol => 0, IFieldSymbol or IPropertySymbol or IMethodSymbol or IEventSymbol => 1, ITypeSymbol => 2, _ => 3 };

    static string KindOf(ISymbol x) => x switch
    {
        ILocalSymbol or IRangeVariableSymbol => "local",
        IParameterSymbol => "parameter",
        IFieldSymbol f => f.ContainingType?.TypeKind == TypeKind.Enum ? "enumMember" : f.IsConst ? "constant" : "field",
        IPropertySymbol => "property",
        IEventSymbol => "event",
        IMethodSymbol => "method",
        ITypeParameterSymbol => "typeParameter",
        INamedTypeSymbol t => t.TypeKind switch { TypeKind.Struct => "struct", TypeKind.Interface => "interface", TypeKind.Enum => "enum", TypeKind.Delegate => "delegate", _ => "class" },
        INamespaceSymbol => "namespace",
        _ => "other",
    };

    /// <summary>
    /// L1 (docs/enterprise-csharp-lab-live-plan.md §2; owner decision 2026-12-10) — the program's compile errors while it is being
    /// written: parsed, its input rebound and compiled exactly as Run does it (same trees, same library, same options), but NEVER
    /// emitted, loaded or run — the diagnostics only. The answer has Run's shape ("compile-error" with the errors in stderr, in the
    /// compiler's own «Program.cs(l,c): error CS…» form, or "success"), so the editor reads it with the same reader as a run's.
    /// </summary>
    [JSExport]
    internal static string Check(string source, string library)
    {
        var total = Stopwatch.StartNew();
        var parsed = CSharpSyntaxTree.ParseText(Wrap(source), ParseOptions, "Program.cs");
        var lib = LibraryFor(library, parsed);
        var compilation = Compile(RedirectStdin(parsed, lib), lib);
        var errors = compilation.GetDiagnostics().Where(d => d.Severity == DiagnosticSeverity.Error).Select(d => d.ToString()).ToList();
        return Result(errors.Count == 0 ? "success" : "compile-error", "", string.Join("\n", errors), total.ElapsedMilliseconds, 0);
    }

    static string Result(string status, string stdout, string stderr, long compileMs, long runMs, JsonObject? input = null)
    {
        var result = new JsonObject { ["status"] = status, ["stdout"] = stdout, ["stderr"] = stderr, ["compileMs"] = compileMs, ["runMs"] = runMs };
        if (input != null) result["input"] = input;   // CE6d: only for a program that ran
        return result.ToJsonString();
    }
}
