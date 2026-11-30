// Visual lab V23 (docs/enterprise-csharp-trace-table-columns.md §3.3) — the columns of «جدول التتبّع» PROPOSED BEFORE THE RUN: the
// program is compiled by the real compiler (Roslyn) and read — it is NEVER run, nothing is planted, nothing is emitted. For every
// method of the writer that the recorder gives a frame (Tracer.cs: the writer's class methods and instance constructors, with a
// body; never lambdas or local functions), the columns its table may show, in the shape the page reads (traceTableSpec.ts):
//   • its parameters (not those of the method the run starts in: Main shows none, as the recorder records it), then its locals by
//     declaration — switched on when their type holds a plain value (a number, bool, char, string, enum; object or a type parameter,
//     which may hold one), or is a reference to an object (shown «null» when it holds none: a chain's end) — the columns the
//     automatic table shows;
//   • the cells a[i] of the same pointers the recorder reports (Tracer.cs, rich + offsets + exprs) over one of its arrays or List<T>;
//   • offered switched off: an array or a collection variable (its column shows only a null), the number of items (`arr.Length`, `list.Count`), a plain field of the writer's class or struct
//     (`p.Age`, `this.Balance`), a static field of the writer's types (`Counter.Made`).
// The page merges this with what the user chose, and, after a run, with what the recording proposes (specFor): a proposal here only
// SAYS what may be shown, it never decides a value. Display only: nothing here reaches grading.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices.JavaScript;
using System.Text.Json.Nodes;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

public static partial class Lab
{
    const int ColumnsPerMethod = 48, ColumnMethods = 40;

    /// <summary>
    /// V23: the proposed columns of every traced method. `optionsJson`: { "entry"?: the method the run starts in (default: Main),
    /// "checks"?: V24 — [{ method, text }] expression columns to check (→ "checks": [{ method, text, ok, reason }]) }.
    /// → { status: "ok", methods: [{ name, line, columns: [{ text, kind: param | var | coll | cell | len | field | static, type, on }] }] }
    ///   | { status: "compile-error", stderr }   (the program as written does not compile: nothing is proposed)
    /// </summary>
    [JSExport]
    internal static string TraceColumns(string source, string library, string optionsJson)
    {
        JsonObject options;
        try { options = JsonNode.Parse(string.IsNullOrWhiteSpace(optionsJson) ? "{}" : optionsJson) as JsonObject ?? new JsonObject(); }
        catch { options = new JsonObject(); }
        string entryName = options["entry"] is JsonValue ev && ev.TryGetValue<string>(out var e) && !string.IsNullOrWhiteSpace(e) ? e : "Main";

        var parsed = CSharpSyntaxTree.ParseText(Wrap(source), ParseOptions, "Program.cs");
        var lib = LibraryFor(library, parsed);
        var compilation = CSharpCompilation.Create("TeacherProgram", lib == null ? new[] { UsingsTree, ShimTree, parsed } : new[] { UsingsTree, ShimTree, parsed, lib },
            Basic.Reference.Assemblies.Net100.References.All, TraceOptions);
        var errors = compilation.GetDiagnostics().Where(d => d.Severity == DiagnosticSeverity.Error).ToList();
        if (errors.Count > 0)
            return new JsonObject { ["status"] = "compile-error", ["stderr"] = string.Join("\n", errors.Take(20).Select(d => d.ToString())) }.ToJsonString();
        var model = compilation.GetSemanticModel(parsed);

        // the same pointers the recorder reports (Tracer.Trace, rich + offsets + exprs): one index only
        var pointers = parsed.GetRoot().DescendantNodes().OfType<ElementAccessExpressionSyntax>()
            .Where(x => x.Expression is IdentifierNameSyntax arr && Readable(arr.Identifier.Text) && (x.ArgumentList.Arguments.Count == 1 || x.ArgumentList.Arguments.Count == 2)
                && x.ArgumentList.Arguments.All(a => IndexToken(a.Expression, true, true) != null))
            .Select(x => string.Join("\u0001", new[] { ((IdentifierNameSyntax)x.Expression).Identifier.Text }
                .Concat(x.ArgumentList.Arguments.Select(a => IndexToken(a.Expression, true, true)!))))
            .Distinct().Take(20).Select(p => p.Split('\u0001')).Where(p => p.Length == 2).ToList();
        var statics = StaticColumns(parsed, model);

        var methods = new JsonArray();
        var seen = new HashSet<string>();
        var bodies = new Dictionary<string, BlockSyntax>();   // V24: each frame name's body, for checking expression columns
        foreach (var node in parsed.GetRoot().DescendantNodes().OfType<BaseMethodDeclarationSyntax>())
        {
            if (methods.Count >= ColumnMethods) break;
            if (node.Body == null || model.GetDeclaredSymbol(node) is not IMethodSymbol symbol || !Traced(symbol, node)) continue;
            if (node is ConstructorDeclarationSyntax && symbol.IsStatic) continue;
            if (node is not (MethodDeclarationSyntax or ConstructorDeclarationSyntax)) continue;
            var name = symbol.MethodKind == MethodKind.Constructor ? symbol.ContainingType.Name : symbol.Name == "__Run" ? "Main" : symbol.Name;
            if (!seen.Add(name)) continue;   // overloads share one frame name, and one table: the first one's columns
            bodies[name] = node.Body;
            var columns = new List<JsonObject>();
            var names = new HashSet<string>();
            void Add(string text, string kind, ITypeSymbol? type, bool on)
            {
                if (columns.Count >= ColumnsPerMethod || !names.Add(text)) return;
                columns.Add(new JsonObject { ["text"] = text, ["kind"] = kind, ["type"] = type == null ? "" : TypeText(type), ["on"] = on });
            }
            bool entry = symbol.Name == entryName || symbol.Name == "__Run";
            var variables = new List<(string Name, ITypeSymbol Type, string Kind)>();
            if (!entry)
                foreach (var p in symbol.Parameters)
                    if (Readable(p.Name) && Recordable(p.Type)) variables.Add((p.Name, p.Type, "param"));
            foreach (var l in Locals(node.Body, model))
                if (Readable(l.Name) && Recordable(l.Type) && !l.IsConst && !l.IsRef) variables.Add((l.Name, l.Type, "var"));
            // a plain value — and a reference to an object, which the automatic table shows when it is null (a chain's end:
            // `Node<int> pos` … `pos = null`, golden.mjs V23); an array or a collection is drawn, never null in a column of its own
            foreach (var (n, t, k) in variables) if (Plain(t) || MayShowNull(t)) Add(n, k, t, true);
            // an array or a collection is drawn: its column shows only a null (`int[] left = null;` in a recursion) — offered off
            foreach (var (n, t, _) in variables) if (!Plain(t) && !MayShowNull(t) && t.IsReferenceType) Add(n, "coll", t, false);
            foreach (var p in pointers)
            {
                var v = variables.FirstOrDefault(x => x.Name == p[0]);
                if (v.Type != null && Indexed(v.Type)) Add(p[0] + "[" + p[1] + "]", "cell", ElementOf(v.Type), true);
            }
            foreach (var (n, t, _) in variables)
            {
                if (LengthName(t) is string len) Add(n + "." + len, "len", compilation.GetSpecialType(SpecialType.System_Int32), false);
                foreach (var (f, ft) in PlainFields(t, parsed)) Add(n + "." + f, "field", ft, false);
            }
            if (!symbol.IsStatic) foreach (var (f, ft) in PlainFields(symbol.ContainingType, parsed)) Add("this." + f, "field", ft, false);
            foreach (var (text, type) in statics) Add(text, "static", type, false);
            methods.Add((JsonNode)new JsonObject { ["name"] = name, ["line"] = LineOf(node), ["columns"] = new JsonArray(columns.Cast<JsonNode>().ToArray()) });
        }
        var result = new JsonObject { ["status"] = "ok", ["methods"] = methods };
        // V24: the expression columns the user wrote, checked as the recorder will plant them (Watch.cs): one expression, proven to only
        // read values, a plain value, and readable at one statement of its method at least
        if (options["checks"] is JsonArray ca)
        {
            var checks = new JsonArray();
            foreach (var c in ca.Take(WatchRules.Max))
            {
                string? cm = null, ct = null;
                try { cm = c?["method"]?.GetValue<string>(); ct = c?["text"]?.GetValue<string>(); } catch { }
                string? reason = null;
                var expr = WatchRules.Parse(ct, out var refused);
                bool ok = false;
                if (expr == null) reason = refused;
                else if (cm == null || !bodies.TryGetValue(cm, out var body)) reason = "لا عملية بهذا الاسم في البرنامج.";
                else
                    foreach (var st in body.DescendantNodes(x => x is not (LambdaExpressionSyntax or AnonymousMethodExpressionSyntax or LocalFunctionStatementSyntax)).OfType<StatementSyntax>().Take(300))
                    {
                        if (WatchRules.Bind(model, st.SpanStart, expr, out var why) != null) { ok = true; break; }
                        reason ??= why;
                        if (why != null && !why.StartsWith("اسم غير معروف") && !why.StartsWith("لا يُفهم") && !why.StartsWith("لا يُترجم")) break;   // the same everywhere
                    }
                checks.Add((JsonNode)new JsonObject { ["method"] = cm ?? "", ["text"] = ct ?? "", ["ok"] = ok, ["reason"] = ok ? null : reason ?? "لا مكان في العملية يُقرأ فيه التعبير." });
            }
            result["checks"] = checks;
        }
        return result.ToJsonString();
    }

    /// <summary>A method the recorder gives a frame (Tracer.cs Traceable): of a class, not async, no iterator / unsafe code.</summary>
    static bool Traced(IMethodSymbol symbol, SyntaxNode node) =>
        !symbol.IsAsync && symbol.ContainingType.TypeKind == TypeKind.Class && !symbol.ReturnsByRef && !symbol.ReturnsByRefReadonly
        && !node.DescendantNodes().Any(n => n is YieldStatementSyntax || n is UnsafeStatementSyntax || n is FixedStatementSyntax || n is StackAllocArrayCreationExpressionSyntax);

    /// <summary>The locals a method declares in its own body (never inside a lambda, an anonymous method or a local function), by
    /// declaration; one per name (the table has one column per name).</summary>
    static List<ILocalSymbol> Locals(BlockSyntax body, SemanticModel model)
    {
        var found = new List<ILocalSymbol>();
        var names = new HashSet<string>();
        foreach (var n in body.DescendantNodes(x => x is not (LambdaExpressionSyntax or AnonymousMethodExpressionSyntax or LocalFunctionStatementSyntax)))
        {
            ISymbol? s = n switch
            {
                VariableDeclaratorSyntax v => model.GetDeclaredSymbol(v),
                ForEachStatementSyntax f => model.GetDeclaredSymbol(f),
                SingleVariableDesignationSyntax d => model.GetDeclaredSymbol(d),
                CatchDeclarationSyntax c when c.Identifier.Text.Length > 0 => model.GetDeclaredSymbol(c),
                _ => null,
            };
            if (s is ILocalSymbol l && names.Add(l.Name)) found.Add(l);
        }
        return found;
    }

    /// <summary>A type whose value the recorder can write (Tracer.cs VarsAt leaves out ref-like and pointer types).</summary>
    static bool Recordable(ITypeSymbol t) => !t.IsRefLikeType && t.TypeKind != TypeKind.Pointer && t.TypeKind != TypeKind.Error;

    /// <summary>A type whose values the recorder writes as a plain value — a column of the automatic table: a number, bool, char,
    /// string, enum (or a nullable one); object, dynamic or a type parameter, which may hold one.</summary>
    static bool Plain(ITypeSymbol t)
    {
        if (t is INamedTypeSymbol { OriginalDefinition.SpecialType: SpecialType.System_Nullable_T } n) t = n.TypeArguments[0];
        if (t.TypeKind == TypeKind.Enum || t.TypeKind == TypeKind.TypeParameter || t.TypeKind == TypeKind.Dynamic) return true;
        return t.SpecialType switch
        {
            SpecialType.System_Object or SpecialType.System_Boolean or SpecialType.System_Char or SpecialType.System_String
                or SpecialType.System_SByte or SpecialType.System_Byte or SpecialType.System_Int16 or SpecialType.System_UInt16
                or SpecialType.System_Int32 or SpecialType.System_UInt32 or SpecialType.System_Int64 or SpecialType.System_UInt64
                or SpecialType.System_Decimal or SpecialType.System_Single or SpecialType.System_Double => true,
            _ => false,
        };
    }

    /// <summary>A reference to an object (the writer's class, the book's Node&lt;T&gt; / BinNode&lt;T&gt; / Stack&lt;T&gt; / Queue&lt;T&gt;): its column
    /// shows «null» when it holds none. Not an array, not one of C#'s collections.</summary>
    static bool MayShowNull(ITypeSymbol t) =>
        t.IsReferenceType && t is not IArrayTypeSymbol && t.SpecialType == SpecialType.None
        && !(t.ContainingNamespace?.ToDisplayString() ?? "").StartsWith("System", StringComparison.Ordinal);

    static bool IsGeneric(ITypeSymbol t, params string[] names) =>
        t is INamedTypeSymbol n && n.IsGenericType && names.Contains(n.Name) && n.ContainingNamespace?.ToDisplayString() == "System.Collections.Generic";
    /// <summary>a[i] is drawn over a one-dimensional array or a List&lt;T&gt; (the page's arrayOf).</summary>
    static bool Indexed(ITypeSymbol t) => t is IArrayTypeSymbol { Rank: 1 } || IsGeneric(t, "List");
    static ITypeSymbol? ElementOf(ITypeSymbol t) => t is IArrayTypeSymbol a ? a.ElementType : t is INamedTypeSymbol n && n.TypeArguments.Length == 1 ? n.TypeArguments[0] : null;
    /// <summary>Length for an array; Count for the collections the recorder draws as a row or a set or a dictionary.</summary>
    static string? LengthName(ITypeSymbol t) =>
        t is IArrayTypeSymbol { Rank: 1 } ? "Length"
        : IsGeneric(t, "List", "LinkedList", "HashSet", "SortedSet", "Dictionary", "SortedDictionary", "SortedList") ? "Count" : null;

    /// <summary>The plain instance fields (and auto-properties) of a class or struct of the writer's own program.</summary>
    static IEnumerable<(string, ITypeSymbol)> PlainFields(ITypeSymbol t, SyntaxTree program)
    {
        if (t is not INamedTypeSymbol n || n.TypeKind is not (TypeKind.Class or TypeKind.Struct)) yield break;
        if (!n.OriginalDefinition.DeclaringSyntaxReferences.Any(r => r.SyntaxTree == program)) yield break;
        foreach (var m in n.GetMembers())
        {
            if (m.IsStatic || m.IsImplicitlyDeclared || !Readable(m.Name)) continue;
            if (m is IFieldSymbol { IsConst: false, AssociatedSymbol: null } f && Plain(f.Type)) yield return (f.Name, f.Type);
            else if (m is IPropertySymbol { IsIndexer: false } p && Plain(p.Type) && AutoProperty(p)) yield return (p.Name, p.Type);
        }
    }
    static bool AutoProperty(IPropertySymbol p) =>
        p.DeclaringSyntaxReferences.Select(r => r.GetSyntax()).OfType<PropertyDeclarationSyntax>()
            .Any(d => d.ExpressionBody == null && d.AccessorList != null && d.AccessorList.Accessors.All(a => a.Body == null && a.ExpressionBody == null));

    /// <summary>The plain static fields (and auto-properties) of the writer's types, not generic: `Type.Field`.</summary>
    static List<(string, ITypeSymbol)> StaticColumns(SyntaxTree program, SemanticModel model)
    {
        var list = new List<(string, ITypeSymbol)>();
        foreach (var type in program.GetRoot().DescendantNodes().OfType<TypeDeclarationSyntax>())
        {
            if (type is not (ClassDeclarationSyntax or StructDeclarationSyntax) || model.GetDeclaredSymbol(type) is not INamedTypeSymbol t) continue;
            if (Generic(t) || !Readable(t.Name)) continue;
            foreach (var m in t.GetMembers())
            {
                if (!m.IsStatic || m.IsImplicitlyDeclared || !Readable(m.Name)) continue;
                if (m is IFieldSymbol { IsConst: false, AssociatedSymbol: null } f && Plain(f.Type)) list.Add((t.Name + "." + f.Name, f.Type));
                else if (m is IPropertySymbol { IsIndexer: false } p && Plain(p.Type) && AutoProperty(p)) list.Add((t.Name + "." + p.Name, p.Type));
            }
        }
        return list;
    }

    static bool Generic(INamedTypeSymbol? t) { for (; t != null; t = t.ContainingType) if (t.IsGenericType) return true; return false; }
    static string TypeText(ITypeSymbol t) { var s = t.ToDisplayString(SymbolDisplayFormat.MinimallyQualifiedFormat); return s.Length > 60 ? s.Substring(0, 57) + "..." : s; }
    static int LineOf(SyntaxNode n) => n.GetLocation().GetLineSpan().StartLinePosition.Line + 1;
}
