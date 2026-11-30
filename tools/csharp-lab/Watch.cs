// Visual lab V24 (docs/enterprise-csharp-trace-table-columns.md §3.4, §10) — EXPRESSION COLUMNS of «جدول التتبّع»: an expression the
// user writes (`n % 10`, `sum / count`, `a[i] > max`) evaluated BY THE RECORDER, in C# itself, at every step of its method — so its
// value is exactly C#'s (integer division, overflow, double printing), never computed again in the page.
// An expression is accepted only when the compiler PROVES it changes nothing (WatchRules.Impure): it may read values — literals,
// variables, parameters, fields, array and List cells, Length / Count, operators, ?:, casts, `this` — and call only a short list of
// pure methods (Math.*, string's and char's, a collection's Contains / IndexOf of plain values, the book's getters). Never an
// assignment, ++ / --, a writer's method, `new`, a lambda, a user-defined operator or conversion, an interpolated string. What is not
// proven pure is refused, with the reason in Arabic. Its value must be a plain value (a number, bool, char, string, enum).
// The text is parsed as ONE expression (anything else is refused) and the parsed expression — never the raw text — is what is planted.
using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

static class WatchRules
{
    internal const int Max = 12, MaxText = 120;
    static readonly CSharpParseOptions Parse0 = new CSharpParseOptions(LanguageVersion.Latest);

    /// <summary>The text as ONE C# expression, or null with the reason.</summary>
    internal static ExpressionSyntax? Parse(string? text, out string? reason)
    {
        reason = null;
        if (string.IsNullOrWhiteSpace(text) || text.Length > MaxText || text.Any(c => char.IsControl(c))) { reason = "التعبير فارغ، أو أطول من 120 حرفًا، أو فيه محرف غير مقبول."; return null; }
        var e = SyntaxFactory.ParseExpression(text, 0, Parse0, true);
        if (e.ContainsDiagnostics || e.GetDiagnostics().Any(d => d.Severity == DiagnosticSeverity.Error) || e.ContainsDirectives
            || e.DescendantTrivia().Any(t => t.IsKind(SyntaxKind.SingleLineCommentTrivia) || t.IsKind(SyntaxKind.MultiLineCommentTrivia)))
        { reason = "ليس تعبير C# واحدًا صحيحًا."; return null; }
        return e;
    }

    /// <summary>The expression bound where a statement starts (`position`, in the writer's method), checked: it compiles there, changes
    /// nothing, and its value is plain. → its operation, or null with the reason.</summary>
    internal static IOperation? Bind(SemanticModel model, int position, ExpressionSyntax e, out string? reason)
    {
        reason = null;
        var stmt = SyntaxFactory.ParseStatement("_ = (" + e.ToString() + ");", 0, Parse0);
        if (stmt is not ExpressionStatementSyntax { Expression: AssignmentExpressionSyntax { Right: ParenthesizedExpressionSyntax paren } })
        { reason = "ليس تعبير C# واحدًا صحيحًا."; return null; }
        SemanticModel? sm;
        try { if (!model.TryGetSpeculativeSemanticModel(position, stmt, out sm) || sm == null) { reason = "لا يُفهم التعبير في هذا المكان."; return null; } }
        catch { reason = "لا يُفهم التعبير في هذا المكان."; return null; }
        IOperation? op;
        try { op = sm.GetOperation(paren.Expression); } catch { op = null; }
        if (op == null || op.DescendantsAndSelf().Any(o => o is IInvalidOperation || o.Type?.TypeKind == TypeKind.Error))
        {
            var unknown = paren.Expression.DescendantNodesAndSelf().OfType<IdentifierNameSyntax>()
                .FirstOrDefault(id => { try { var s = sm.GetSymbolInfo(id); return s.Symbol == null && s.CandidateSymbols.IsEmpty; } catch { return true; } });
            reason = unknown != null ? "اسم غير معروف هنا: " + unknown.Identifier.Text : "لا يُترجم التعبير هنا.";
            return null;
        }
        if (Impure(op) is string why) { reason = why; return null; }
        if (!PlainValue(op.Type)) { reason = "قيمته ليست قيمة بسيطة (عدد، نص، حرف، true / false)."; return null; }
        return op;
    }

    static bool PlainValue(ITypeSymbol? t)
    {
        if (t == null) return false;
        if (t is INamedTypeSymbol { OriginalDefinition.SpecialType: SpecialType.System_Nullable_T } n) t = n.TypeArguments[0];
        if (t.TypeKind == TypeKind.Enum) return true;
        return t.SpecialType is SpecialType.System_Boolean or SpecialType.System_Char or SpecialType.System_String or SpecialType.System_SByte
            or SpecialType.System_Byte or SpecialType.System_Int16 or SpecialType.System_UInt16 or SpecialType.System_Int32 or SpecialType.System_UInt32
            or SpecialType.System_Int64 or SpecialType.System_UInt64 or SpecialType.System_Decimal or SpecialType.System_Single or SpecialType.System_Double;
    }
    static bool Simple(ITypeSymbol? t) => t != null && (t.SpecialType != SpecialType.None && t.SpecialType != SpecialType.System_Object || t.TypeKind == TypeKind.Enum);

    static readonly HashSet<string> StringMethods = new HashSet<string> {
        "Substring", "Contains", "IndexOf", "LastIndexOf", "StartsWith", "EndsWith", "ToUpper", "ToLower", "ToUpperInvariant", "ToLowerInvariant",
        "Trim", "TrimStart", "TrimEnd", "Replace", "Equals", "CompareTo", "IsNullOrEmpty", "IsNullOrWhiteSpace", "PadLeft", "PadRight",
        "Insert", "Remove", "Compare", "CompareOrdinal", "Split", "ToCharArray" };
    static readonly HashSet<string> CharMethods = new HashSet<string> {
        "IsDigit", "IsLetter", "IsUpper", "IsLower", "IsWhiteSpace", "IsLetterOrDigit", "IsPunctuation", "ToUpper", "ToLower", "GetNumericValue",
        "Equals", "CompareTo" };
    static readonly HashSet<string> CollectionTypes = new HashSet<string> { "List", "LinkedList", "HashSet", "SortedSet", "Dictionary", "SortedDictionary", "SortedList", "Stack", "Queue" };
    static readonly HashSet<string> CollectionMethods = new HashSet<string> { "Contains", "ContainsKey", "ContainsValue", "IndexOf", "LastIndexOf", "Peek" };

    static bool Collection(INamedTypeSymbol? t) =>
        t != null && t.ContainingNamespace?.ToDisplayString() == "System.Collections.Generic" && CollectionTypes.Contains(t.Name) && t.TypeArguments.All(Simple);
    /// <summary>The book's own getters (CourseLibrary.cs): GetValue(), GetNext(), HasNext(), IsEmpty(), Top() … — no parameter.</summary>
    static bool BookGetter(IMethodSymbol m) =>
        m.Parameters.Length == 0 && !m.ReturnsVoid && (m.Name.StartsWith("Get", StringComparison.Ordinal) || m.Name.StartsWith("Has", StringComparison.Ordinal)
            || m.Name.StartsWith("Is", StringComparison.Ordinal) || m.Name == "Top" || m.Name == "Head")
        && m.OriginalDefinition.DeclaringSyntaxReferences.Any(r => r.SyntaxTree.FilePath == "CourseLibrary.cs");
    static bool AutoProperty(IPropertySymbol p) =>
        p.DeclaringSyntaxReferences.Select(r => r.GetSyntax()).OfType<PropertyDeclarationSyntax>()
            .Any(d => d.ExpressionBody == null && d.AccessorList != null && d.AccessorList.Accessors.All(a => a.Body == null && a.ExpressionBody == null));

    /// <summary>Why the expression might change something (null: proven to only read values).</summary>
    internal static string? Impure(IOperation root)
    {
        foreach (var o in root.DescendantsAndSelf())
        {
            switch (o)
            {
                case ILiteralOperation or ILocalReferenceOperation or IParameterReferenceOperation or IInstanceReferenceOperation or IFieldReferenceOperation
                    or IArrayElementReferenceOperation or IConditionalOperation or IDefaultValueOperation or IArgumentOperation or ITypeOfOperation
                    or IIsTypeOperation or ICoalesceOperation or IParenthesizedOperation:
                    continue;
                case IBinaryOperation b: if (b.OperatorMethod != null) return "يستعمل عاملًا معرّفًا في البرنامج: " + b.OperatorMethod.Name; continue;
                case IUnaryOperation u: if (u.OperatorMethod != null) return "يستعمل عاملًا معرّفًا في البرنامج: " + u.OperatorMethod.Name; continue;
                case IConversionOperation c: if (c.OperatorMethod != null) return "يستعمل تحويلًا معرّفًا في البرنامج."; continue;
                case IIncrementOrDecrementOperation: return "يغيّر قيمة (++ أو --): العمود يقرأ فقط.";
                case IAssignmentOperation: return "يغيّر قيمة (إسناد): العمود يقرأ فقط.";
                case IInvocationOperation inv:
                {
                    var m = inv.TargetMethod;
                    var owner = m.ContainingType;
                    bool ok = owner?.ToDisplayString() == "System.Math"
                        || owner?.SpecialType == SpecialType.System_String && StringMethods.Contains(m.Name)
                        || owner?.SpecialType == SpecialType.System_Char && CharMethods.Contains(m.Name)
                        || m.Name == "ToString" && m.Parameters.Length == 0 && Simple(inv.Instance?.Type)
                        || (m.Name == "Equals" || m.Name == "CompareTo") && Simple(owner) && m.Parameters.All(p => Simple(p.Type))
                        || CollectionMethods.Contains(m.Name) && Collection(owner)
                        || BookGetter(m);
                    if (!ok) return "يستدعي عملية قد تغيّر شيئًا: " + m.Name + ". المسموح: Math، ودوال النص والحرف، و Contains / IndexOf، ودوال القراءة في فئات الكتاب.";
                    continue;
                }
                case IPropertyReferenceOperation p:
                {
                    var prop = p.Property;
                    var owner = prop.ContainingType;
                    bool ok = prop.Name == "Length" && (owner?.SpecialType == SpecialType.System_String || owner?.SpecialType == SpecialType.System_Array)
                        || prop.IsIndexer && owner?.SpecialType == SpecialType.System_String
                        || (prop.Name == "Count" || prop.IsIndexer) && Collection(owner)
                        || !prop.IsIndexer && AutoProperty(prop);
                    if (!ok) return "يقرأ خاصية قد تشغّل كودًا: " + prop.Name + ".";
                    continue;
                }
                case IObjectCreationOperation or IArrayCreationOperation or IAnonymousObjectCreationOperation: return "ينشئ كائنًا: العمود يقرأ فقط.";
                case IAnonymousFunctionOperation or IDelegateCreationOperation: return "فيه دالة لامية: العمود يقرأ فقط.";
                default: return "لا يُقبل في عمود تعبير: " + o.Kind + ".";
            }
        }
        return null;
    }

    /// <summary>Whether the expression reads a ref / out / in parameter (a closure cannot capture one: such a step leaves it out).</summary>
    internal static bool ReadsRefParameter(IOperation op) =>
        op.DescendantsAndSelf().OfType<IParameterReferenceOperation>().Any(p => p.Parameter.RefKind != RefKind.None);
}
