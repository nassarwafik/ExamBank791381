// @vitest-environment happy-dom
// Review fix 6 (#963, RF6-963-1, RF6-963-2) — the independent reviewer's regression cases, added as given (synthetic data): the import
// preview against the real student card on the real toExamQuestion, LF and CRLF, for the three converting types.
import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,cleanup} from '@testing-library/react';
import ImportQuestionsPanel,{toExamQuestion} from './ImportQuestionsPanel';
import StudentQuestionCard from './StudentQuestionCard';
import {createEmptyImportSession} from './importSession';
afterEach(()=>{cleanup();vi.unstubAllGlobals()});
const h="| جهاز | منفذ |",r="| R77 | G0/1 |";
const cases=[
 {name:"Cisco", lines:["show ip interface brief","  | include up",h,r]},
 {name:"OR",lines:["if (vlan == 10","  || vlan == 20)",h,r]},
 {name:"tail",lines:["اقرأ الجدول","  "+h,"  "+r,"| R78 | G0/2 |","| include up","ما المنافذ المعروضة؟"]},
];
for(const {name,lines} of cases)for(const sep of ["\n","\r\n"])for(const presentationType of ["wordBank","matching","ordering"] as const){
 it([name,JSON.stringify(sep),presentationType].join(" "),async()=>{
 const item={importedQuestionId:"q",importJobId:"j",sourceFileName:"test.pdf",pageNumbers:[],questionNumberGuess:"",topic:null,difficulty:null,presentationType,confidence:1,text:lines.join(sep),options:[],hasVisibleAnswer:false,answerText:"",requiresManualReview:false,images:[],section:null,sectionConfidence:0,wordBankInput:"أ, ب"};
 vi.stubGlobal("fetch",vi.fn(async()=>Response.json({ok:true,topics:[],duplicates:{}})));
 const panel=render(<ImportQuestionsPanel token="t" topicsCatalog={[]} hasOpenDraft={false} currentExamQuestionCount={0} session={{...createEmptyImportSession(),pool:[item]}} onSessionChange={()=>{}} onBuildNewExam={()=>{}} onAppendToExam={()=>{}}/>);
 await screen.findAllByText("test.pdf");
 const row=panel.container.querySelector(".import-question-item")!;
 const teacher=row.textContent!;
 const notes=Array.from(row.querySelectorAll('[role=note]')).map(x=>x.textContent).join(" ");
 cleanup();
 const q=toExamQuestion(item,0,1);
 const card=render(<StudentQuestionCard q={q as never} index={0} id="q" answer={undefined} onChoice={()=>{}} onSeq={()=>{}} onTable={()=>{}} onText={()=>{}} onField={()=>{}} />);
 const prompt=card.container.querySelector(".iex-qtext")?.textContent;
 expect(q.fields).toHaveLength(name==="tail"?2:1);
 if(name==="tail"){
  expect(prompt).toContain("R77");
  expect(prompt).not.toContain("include up");
  expect(card.container.querySelectorAll(".iex-table-wrap table")).toHaveLength(1);
  expect(notes).toContain("| include up");
  expect(notes).toContain("ما المنافذ المعروضة؟");
 }else{
  expect(prompt).toEqual(lines.slice(0,2).join(sep));
  expect(card.container.querySelectorAll(".iex-table-wrap table")).toHaveLength(0);
  expect(teacher).not.toContain("يبقى الجدول");
  expect(notes).toContain("يتحوّل إلى حقول");
  expect(notes).toContain("R77");
 }
 });
}
