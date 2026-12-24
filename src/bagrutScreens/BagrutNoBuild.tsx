/**
 * BGR61 — «بناء الطبقة» for a coordinator who cannot build yet (design record §68): why, and who opens it. The server decides both: the
 * owner's switch on the layer, and the permission of the account (`missing`: its label, "" when he holds it).
 */
export default function BagrutNoBuild({ switchedOff, missing }: { switchedOff: boolean; missing: string }) {
  return (
    <div className="eb-bg-state" role="status">
      <h2>بناء الطبقة غير متاح لك بعد</h2>
      <p>من هنا يضيف المركّز المعلمين والصفوف والطلاب. قبل ذلك يلزم من مالك المنصة:</p>
      <ul>
        {switchedOff && <li>أن يشغّل البناء لهذه الطبقة: «بجروتي+» ← بطاقة الطبقة ← «تشغيل بناء المركّز».</li>}
        {missing && <li>أن يضيف لحسابك صلاحية «<bdi>{missing}</bdi>»: صفحتك عنده ← «الصلاحيات».</li>}
      </ul>
      <p>بعد ذلك أعد تحميل الصفحة.</p>
    </div>
  );
}
