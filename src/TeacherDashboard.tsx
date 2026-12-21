import {Fragment,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import { chartPalette } from "./projects/chartPalette";
import {TodaySlot} from "./teacher/todaySlot";
import {Chart as ChartJS,CategoryScale,LinearScale,PointElement,LineElement,BarElement,ArcElement,Tooltip,Legend,Filler,type ChartOptions} from "chart.js";
import {Line,Doughnut,Bar} from "react-chartjs-2";
import {IconMedal,IconRefresh,IconDownload,IconPrint,IconSparkles,IconCheck,IconWarning,IconInfo,IconGraduation,IconAssignments,IconUser,IconChevronBack,IconLogout} from "./icons";
import "./dashboard-cards.css";
import "./dashboard-lists.css";
import {useShowMore} from "./ui/useShowMore";
import {ShowMoreBar} from "./ui/ShowMoreBar";
import {nameInitials} from "./projects/projectLook";
import {MEDAL_COLORS,MEDAL_LABELS} from "./medals";
import QuestionTextBlock from "./QuestionTextBlock";
import {REACTIONS,eventTypeOf,feedEventParts,type ReactionId,type FeedMedal,type FeedRank,type FeedProject,type FeedStage} from "./achievements";
import {RANK_VISUALS} from "./studentRankVisuals";
// Phase 11A — the ONE trusted CSV cell encoder (quotes + formula-injection guard), shared with the Reports Center.
import {csvCell,downloadCsv} from "./reports/csv";
import {assignmentResultsCsvRows,exportFilename} from "./teacher/teacherExports";
import {stageVisual} from "./studentStageVisuals";
import type {RankTier} from "./studentRank";
import {visualImgProps} from "./studentVisualSizes";
import {resolveGradingStatus,type GradingStatus} from "./gradingStatus";
import StatCard from "./ui/StatCard";
import SectionHeader from "./ui/SectionHeader";
import ChartCard from "./ui/ChartCard";
import {fmtPct,trendPoints,topicPoints,trendModel,submissionModel,distributionModel,classComparisonModel,topicModel} from "./teacher/dashboardChartTables";
import {teacherFetchJson} from "./teacherFetch";
import {useCan} from "./shell/teacherAccessContext";
ChartJS.register(CategoryScale,LinearScale,PointElement,LineElement,BarElement,ArcElement,Tooltip,Legend,Filler);

type DashboardProps={token:string};
/** DC2 — the quick filters of «طلاب يحتاجون متابعة» and «متابعة الواجبات», and how many rows each shows at first. */
type FollowFilter="all"|"high"|"medium";
type AssignFilter="all"|"review"|"missing";
const LIST_STEP=6;
/** A score's band for the small meter beside it (presentation only). */
const scoreLevel=(value:number|null)=>value===null?"none":value<50?"low":value<75?"mid":"high";
const cellMeter=(value:number|null)=><span className="eb-dc-meter" data-level={scoreLevel(value)} aria-hidden="true"><span style={{inlineSize:Math.max(0,Math.min(100,Number(value)||0))+"%"}}/></span>;
/** A pill filter: the count is part of the button's text, so its accessible name says it too. */
function FilterPills<T extends string>({label,value,options,onChange}:{label:string;value:T;options:{key:T;text:string;count:number;tone?:string}[];onChange:(v:T)=>void}){
 return <div className="eb-dc-filter" role="group" aria-label={label}>{options.map(o=><button key={o.key} type="button" aria-pressed={value===o.key} data-tone={o.tone} onClick={()=>onChange(o.key)}>{o.text}<span className="eb-dc-filter-count">{o.count}</span></button>)}</div>;
}
/** Phase 8A — the ONE analytics scope of the dashboard: GLOBAL (no class), CLASS (class only), STUDENT (class + student). */
type ScopeMode="global"|"class"|"student";
type ClassItem={classId:string;name:string;grade:string;schoolYear:string;active:boolean;studentCount:number};
type AssignmentTrend={assignmentId:string;classId:string;className:string;title:string;dueAt:string;date:string;students:number;submitted:number;missing:number;pendingReview:number;completionRate:number;average:number|null;highest:number|null;lowest:number|null};
type ClassComparison={classId:string;name:string;grade:string;students:number;assignments:number;expected:number;submitted:number;missing:number;pendingReview:number;completionRate:number;average:number|null};
type TopicAnalytics={topic:string;average:number|null;gradedQuestions:number};
type FollowUp={userId:string;displayName:string;identityNumber:string;classId:string;className:string;average:number|null;assigned:number;completed:number;missing:number;completionRate:number;trendDelta:number;trend:"improving"|"declining"|"stable";lastLoginAt:string;severity:"high"|"medium"|"low";reasons:string[]};
type Insight={tone:"success"|"warning"|"info";title:string;text:string};
type StudentDetail={userId:string;displayName:string;classId:string;className:string;average:number|null;assigned:number;completed:number;missing:number;completionRate:number;trendDelta:number;trend:"improving"|"declining"|"stable";lastLoginAt:string;needsFollowUp?:boolean;reasons?:string[];scoreTrend:Array<{assignmentId:string;title:string;date:string;percentage:number}>;topicAnalytics:TopicAnalytics[]};
type Analytics={
 ok:true;generatedAt:string;
 scope:{mode?:ScopeMode;classId:string;className:string;studentId?:string;studentName?:string;from:string;to:string};
 classes:ClassItem[];
 kpis:{activeClasses:number;activeStudents:number;publishedAssignments:number;submissions:number;expectedSubmissions:number;missingSubmissions:number;pendingReview:number;lateSubmissions:number;completionRate:number;average:number|null;highest:number|null;lowest:number|null;performanceChange:number;followUpStudents:number;neverLogged:number};
 submissionStatus:{submitted:number;missing:number;pendingReview:number;late:number};
 gradeDistribution:Array<{label:string;count:number}>;
 assignmentTrend:AssignmentTrend[];
 classComparison:ClassComparison[];
 topicAnalytics:TopicAnalytics[];
 followUp:FollowUp[];
 topImprovers:FollowUp[];
 insights:Insight[];
 students:Array<{userId:string;displayName:string}>;
 studentDetail:StudentDetail|null;
 /** Tadris+ P7-A1 — the analytics widgets this answer carries (absent on an older API → every section). */
 widgets?:string[];
};
type StudentProfile={
 student:{userId:string;displayName:string;identityNumber:string;firstName:string;familyName:string;classId:string;active:boolean;archived:boolean;createdAt:string;lastLoginAt:string};
 classroom:{classId:string;name:string;grade:string;schoolYear:string}|null;
 stats:{assigned:number;completed:number;pending:number;average:number|null;lastLoginAt:string};
 assignments:Array<{assignmentId:string;title:string;status:string;dueAt:string;totalMarks:number;attemptsUsed:number;latestScore:number|null;latestPercentage:number|null;submittedAt:string;gradingStatus?:GradingStatus;finalized?:boolean}>;
 withheld?:string[];   // Tadris+ P7-A1 — ["assignments"]: not part of this teacher's access (the server did not compute it)
};
type AssignmentResults={
 assignment:{assignmentId:string;title:string;maxAttempts:number;totalMarks:number};
 stats:{students:number;submitted:number;pendingReview:number;average:number|null;highest:number|null;lowest:number|null};
 students:Array<{studentId:string;studentName:string;studentCode:string;attemptsUsed:number;allowedAttempts:number;attempts:Array<{attemptNumber:number;score:number;totalMarks:number;percentage:number;submittedAt:string;gradingStatus?:GradingStatus;finalized:boolean}>;latestResult:{attemptNumber:number;score:number;totalMarks:number;percentage:number;submittedAt:string;gradingStatus?:GradingStatus;finalized:boolean}|null}>;
};
type AttemptReview={
 assignment:{assignmentId:string;title:string;totalMarks:number};
 student:{studentId:string;studentName:string;studentCode:string};
 attempt:{attemptNumber:number;submittedAt:string;score:number;totalMarks:number;percentage:number;manualReviewMarks:number;gradingStatus?:GradingStatus;finalized:boolean;teacherFeedback:string};
 attempts:Array<{attemptNumber:number;submittedAt:string;score:number;totalMarks:number;percentage:number;manualReviewMarks:number;gradingStatus?:GradingStatus;finalized:boolean}>;
 questions:Array<{questionId:string;questionNumber:number;text:string;marks:number;type:string;questionTypeVersion?:unknown;structuredTable?:boolean;autoGrade:{score:number;maxMarks:number;correct:boolean;manualReview:boolean;reviewed?:boolean}|null;manualScore:number|null;teacherComment:string}>;
};
type RangeKey="all"|"30"|"90"|"365";
type AchievementPost={postId:string;eventType?:string;classId:string;className:string;studentDisplayName:string;assignmentTitle:string;tier?:"gold"|"silver"|"bronze";medal?:FeedMedal|null;rank?:FeedRank|null;stage?:FeedStage|null;project?:FeedProject|null;createdAt:string;reactionCounts:Record<ReactionId,number>;teacherReaction:ReactionId|null;teacherNote:string};
// The SAME event wording as the student feed (achievements.feedEventParts); the class name follows the student's name.
// Stage-era global events use the 25-stage titles; historical global events and project ranks the legacy six-rank titles.
const FEED_LABELS={medal:(tier:string)=>MEDAL_LABELS[tier as keyof typeof MEDAL_LABELS]||tier,rank:(tier:string)=>RANK_VISUALS[tier as RankTier]?.title||tier,stage:(n:number)=>stageVisual(n).title};
function AchievementIcon({post}:{post:AchievementPost}){
 const type=eventTypeOf(post);
 if(type==="medal"){const tier=post.medal?.tier||post.tier||"bronze";return <IconMedal size={22} style={{color:MEDAL_COLORS[tier]}}/>;}
 const stageNumber=Number(post.stage?.stageNumber);
 if(type==="global_rank_up"&&Number.isInteger(stageNumber)&&stageNumber>=1) return <img className="achievement-rank-art is-stage" {...visualImgProps(stageVisual(stageNumber).images,32)} alt="" aria-hidden="true" width={32} height={32} loading="lazy" decoding="async"/>;
 // Owner decision 2026-12-18 — a project completed before its exam form was handed in carries no project rank: a neutral check.
 if(type==="project_complete"&&!post.project?.tier) return <IconCheck size={22} aria-hidden="true"/>;
 const tier=(type==="global_rank_up"?post.rank?.tier:post.project?.tier)||"beginner";
 return <img className="achievement-rank-art" {...visualImgProps((RANK_VISUALS[tier as RankTier]||RANK_VISUALS.beginner).images,32)} alt="" aria-hidden="true" width={32} height={32} loading="lazy" decoding="async"/>;
}
function AchievementText({post}:{post:AchievementPost}){
 const parts=feedEventParts(post,FEED_LABELS);
 return <p>{parts.map((part,i)=>part.strong?<strong key={i}>{part.text}</strong>:<span key={i}>{part.text}</span>)} <span className="eb-muted">({post.className})</span></p>;
}
type DrillKind="assignment"|"profile"|"review";

const fmtDate=(value:string)=>value?new Date(value).toLocaleString("ar",{dateStyle:"medium",timeStyle:"short"}):"—";
const clampPct=(value:number|null)=>Math.max(0,Math.min(100,Number(value??0)));
const maskIdentity=(value:string)=>value?"•••••"+value.slice(-4):"—";
const trendText=(delta:number)=>delta>=5?"يتحسن":delta<=-5?"يتراجع":"مستقر";
const trendIcon=(delta:number)=>delta>=5?"↑":delta<=-5?"↓":"→";
const REDUCED_MOTION_QUERY="(prefers-reduced-motion: reduce)";
/** UX-R3 — the dashboard charts read the shared token palette (projects/chartPalette: deep purple, its lavender step, semantic
 *  hues) instead of blue literals; Chart.js needs resolved strings, so it is read once per chart mount. */
const useChartPalette=()=>useMemo(()=>chartPalette(),[]);
const ATTENTION_PREVIEW=5;

/** Chart.js animation config honouring the OS reduced-motion preference (read once per mount, updated on change). */
function usePrefersReducedMotion(){
 const [reduce,setReduce]=useState(()=>typeof window!=="undefined"&&typeof window.matchMedia==="function"&&window.matchMedia(REDUCED_MOTION_QUERY).matches===true);
 useEffect(()=>{
  if(typeof window==="undefined"||typeof window.matchMedia!=="function")return;
  const mq=window.matchMedia(REDUCED_MOTION_QUERY);
  if(!mq||typeof mq.addEventListener!=="function")return;
  const onChange=()=>setReduce(mq.matches===true);
  mq.addEventListener("change",onChange);
  return()=>mq.removeEventListener("change",onChange);
 },[]);
 return reduce;
}
const chartAnimation=(reduce:boolean,duration:number)=>reduce?false as const:{duration,easing:"easeOutQuart" as const};

/* ------------------------------------------------------------------ charts
   Every dataset below is computed from the same payload fields as before UX-3
   (labels/data arrays are unchanged); UX-3 only adds a text summary for
   assistive technology and the reduced-motion switch. */
/* 21E.2 — each chart is now the FIGURE of a shared ChartCard: the card owns the title, the accessible name (the same text
   summary as before, from teacher/dashboardChartTables) and the data-table equivalent; these components only draw the
   canvas. The series handed to Chart.js are unchanged. */
function LineChart({items,student=false}:{items:AssignmentTrend[];student?:boolean}){
 const reduce=usePrefersReducedMotion();
 const palette=useChartPalette();
 const points=trendPoints(items);
 const seriesLabel=student?"علامة الطالب":"متوسط العلامات";
 const data=useMemo(()=>({labels:points.map(x=>x.title),datasets:[{label:seriesLabel,data:points.map(x=>clampPct(x.average)),borderColor:palette.primary,backgroundColor:palette.primarySoft,pointBackgroundColor:palette.primary,pointBorderColor:"#fff",pointBorderWidth:2,pointRadius:4,pointHoverRadius:7,borderWidth:3,tension:.38,fill:true}]}),[points,seriesLabel,palette]);
 const options:ChartOptions<"line">=useMemo(()=>({responsive:true,maintainAspectRatio:false,animation:chartAnimation(reduce,1050),interaction:{mode:"index",intersect:false},plugins:{legend:{display:false},tooltip:{rtl:true,callbacks:{label:i=>(student?" العلامة: ":" المتوسط: ")+Number(i.raw||0).toFixed(1)+"%"}}},scales:{y:{beginAtZero:true,max:100,ticks:{callback:v=>v+"%"},grid:{color:palette.grid}},x:{grid:{display:false},ticks:{maxRotation:0,autoSkip:true,maxTicksLimit:8}}}}),[reduce,student,palette]);
 return <div className="analytics-chart-canvas analytics-chart-line"><Line data={data} options={options} aria-hidden="true"/></div>;
}
function DonutChart({submitted,missing,pendingReview}:{submitted:number;missing:number;pendingReview:number}){
 const reduce=usePrefersReducedMotion();
 const palette=useChartPalette();
 const total=Math.max(1,submitted+missing);
 const data=useMemo(()=>({labels:["تم التسليم","لم يُسلّم"],datasets:[{data:[submitted,missing],backgroundColor:[palette.primary,palette.status.not_started],borderColor:["#fff","#fff"],borderWidth:4,hoverOffset:8}]}),[submitted,missing,palette]);
 const options:ChartOptions<"doughnut">=useMemo(()=>({responsive:true,maintainAspectRatio:false,cutout:"72%",animation:chartAnimation(reduce,1150),plugins:{legend:{display:false},tooltip:{rtl:true}}}),[reduce]);
 return <div className="analytics-donut-layout"><div className="analytics-chart-canvas analytics-chart-donut"><Doughnut data={data} options={options} aria-hidden="true"/><div className="analytics-donut-center"><strong>{fmtPct(submitted/total*100)}</strong><span>تسليم</span></div></div><div className="analytics-legend"><span><i className="legend-dot submitted"/>تم التسليم <b>{submitted}</b></span><span><i className="legend-dot missing"/>لم يُسلّم <b>{missing}</b></span><span><i className="legend-dot review"/>تحتاج مراجعة <b>{pendingReview}</b></span></div></div>;
}
function GradeDistributionChart({items,student=false}:{items:Array<{label:string;count:number}>;student?:boolean}){
 const reduce=usePrefersReducedMotion();
 const palette=useChartPalette();
 const data=useMemo(()=>({labels:items.map(x=>x.label),datasets:[{label:student?"عدد الواجبات":"عدد الطلاب",data:items.map(x=>x.count),backgroundColor:palette.series[0],borderRadius:8,borderSkipped:false}]}),[items,student,palette]);
 const options:ChartOptions<"bar">=useMemo(()=>({responsive:true,maintainAspectRatio:false,animation:chartAnimation(reduce,1000),plugins:{legend:{display:false},tooltip:{rtl:true}},scales:{y:{beginAtZero:true,ticks:{precision:0},grid:{color:palette.grid}},x:{grid:{display:false}}}}),[reduce,palette]);
 return <div className="analytics-chart-canvas analytics-chart-bar"><Bar data={data} options={options} aria-hidden="true"/></div>;
}
function ClassComparisonChart({items,onSelect}:{items:ClassComparison[];onSelect:(id:string)=>void}){
 const reduce=usePrefersReducedMotion();
 const palette=useChartPalette();
 const data=useMemo(()=>({labels:items.map(x=>x.name),datasets:[{label:"متوسط الصف",data:items.map(x=>clampPct(x.average)),backgroundColor:palette.series[1],borderRadius:8,borderSkipped:false}]}),[items,palette]);
 const options:ChartOptions<"bar">=useMemo(()=>({responsive:true,maintainAspectRatio:false,indexAxis:"y",animation:chartAnimation(reduce,1050),onClick:(_e,els)=>{const i=els[0]?.index;if(i!==undefined&&items[i])onSelect(items[i].classId)},plugins:{legend:{display:false},tooltip:{rtl:true,callbacks:{label:i=>" المتوسط: "+Number(i.raw||0).toFixed(1)+"%"}}},scales:{x:{beginAtZero:true,max:100,ticks:{callback:v=>v+"%"},grid:{color:palette.grid}},y:{grid:{display:false}}}}),[items,onSelect,reduce,palette]);
 return <div className="analytics-chart-canvas analytics-chart-class"><Bar data={data} options={options} aria-hidden="true"/></div>;
}
/* Phase 21H.5 — every canvas is aria-hidden: the ChartCard figure around it (role="img") carries the chart's name and summary,
   and Chart.js marks its canvas role="img" with no name of its own (axe role-img-alt). */
/** The operable class picker of the comparison chart — rendered OUTSIDE the figure (role="img" hides its children). */
function ClassPicker({items,selectedClassId,onSelect}:{items:ClassComparison[];selectedClassId:string;onSelect:(id:string)=>void}){
 return <ul className="eb-chart-picker" aria-label="اختيار صف لعرض تفاصيله">{items.map(item=><li key={item.classId}><button type="button" className="eb-chart-picker-item" aria-pressed={item.classId===selectedClassId} onClick={()=>onSelect(item.classId)}><span>{item.name}</span><b>{fmtPct(item.average)}</b></button></li>)}</ul>;
}
function TopicChart({items}:{items:TopicAnalytics[]}){
 const reduce=usePrefersReducedMotion();
 const palette=useChartPalette();
 const visible=topicPoints(items);
 const data=useMemo(()=>({labels:visible.map(x=>x.topic),datasets:[{label:"متوسط الموضوع",data:visible.map(x=>clampPct(x.average)),backgroundColor:visible.map(x=>Number(x.average||0)<60?palette.scale.low:Number(x.average||0)>=80?palette.scale.high:palette.scale.mid),borderRadius:7,borderSkipped:false}]}),[visible,palette]);
 const options:ChartOptions<"bar">=useMemo(()=>({responsive:true,maintainAspectRatio:false,indexAxis:"y",animation:chartAnimation(reduce,1100),plugins:{legend:{display:false},tooltip:{rtl:true,callbacks:{label:i=>" المتوسط: "+Number(i.raw||0).toFixed(1)+"%"}}},scales:{x:{beginAtZero:true,max:100,ticks:{callback:v=>v+"%"},grid:{color:palette.grid}},y:{grid:{display:false}}}}),[reduce,palette]);
 return <div className="analytics-chart-canvas analytics-chart-topic"><Bar data={data} options={options} aria-hidden="true"/></div>;
}
const emptyChart=(text:string)=><div className="analytics-empty-chart">{text}</div>;
const EMPTY_TABLE={columns:[],rows:[]};

/* ------------------------------------------------------------ drill panel
   Dashboard-private (not the global Modal). Desktop ≥1280: docked at the
   inline-end of the dashboard column; below that it is a full-width block in
   the page flow. The heading receives focus when the panel opens; the
   dashboard returns focus to the opening control on close. */
function DashboardDrillPanel({kind,title,subtitle,onClose,children}:{kind:DrillKind;title:ReactNode;subtitle?:ReactNode;onClose:()=>void;children:ReactNode}){
 const headingRef=useRef<HTMLHeadingElement>(null);
 const titleId="eb-drill-"+kind+"-title";
 useEffect(()=>{headingRef.current?.focus()},[]);
 return <aside className={"eb-drill-panel eb-drill-"+kind} aria-labelledby={titleId} data-drill={kind}>
  <div className="eb-drill-head">
   <div className="eb-drill-head-text"><h2 id={titleId} ref={headingRef} tabIndex={-1} className="eb-drill-title">{title}</h2>{subtitle&&<p className="eb-drill-subtitle">{subtitle}</p>}</div>
   <button type="button" className="eb-drill-close" onClick={onClose}>إغلاق</button>
  </div>
  <div className="eb-drill-body">{children}</div>
 </aside>;
}

/* The `count` is the authoritative KPI value for the category; `items` are the
   rows the payload happens to carry for it (followUp is sorted and cut to 20 by
   the backend, so a category can have a positive count with no listed rows).
   The locked empty string is therefore shown only when the count is zero;
   a positive count without rows renders a truthful partial-details note. */
// DC1 (owner request 2026-12-17) — each attention card carries a round icon in its tone (decorative); with nothing waiting the
// icon turns into a green tick. The heading takes focus when a KPI figure jumps to it (jumpTo below).
function AttentionCard({id,title,count,tone,items,empty,icon}:{id:string;title:string;count:number;tone:"danger"|"attention"|"info";items:Array<{key:string;label:string;meta:string;onOpen:()=>void}>;empty:string;icon:ReactNode}){
 const shown=items.slice(0,ATTENTION_PREVIEW);
 const rest=items.length-shown.length;
 let body:ReactNode;
 if(shown.length)body=<ul className="eb-attention-list">{shown.map(item=><li key={item.key}><button type="button" className="eb-attention-item" onClick={item.onOpen}><span className="eb-attention-item-label">{item.label}</span><span className="eb-attention-item-meta">{item.meta}</span></button></li>)}</ul>;
 else if(count===0)body=<p className="eb-attention-empty">{empty}</p>;
 else body=<p className="eb-attention-partial">توجد {count} حالات ضمن النطاق الحالي، لكن تفاصيلها ليست ضمن قائمة المتابعة المختصرة.</p>;
 // Phase 21H.0 — nothing waiting → no alarm colour.
 return <article className={"eb-attention-card tone-"+(count>0?tone:"neutral")} aria-labelledby={id}>
  <h3 id={id} tabIndex={-1} className="eb-attention-title"><span>{title}</span><span className="eb-attention-icon" aria-hidden="true">{count>0?icon:<IconCheck size={18}/>}</span><span className="eb-attention-count">{count}</span></h3>
  {body}
  {rest>0&&<p className="eb-attention-more">و{rest} أخرى ضمن النطاق الحالي</p>}
 </article>;
}

function TeacherDashboard({token}:DashboardProps){
 // Tadris+ P8-B1b — the AI analysis (/api/teacher-analytics-ai) needs reports.ai.use: without it the section is not offered.
 const mayAi=useCan()("reports.ai.use");
 // Phase 21H.2 — the live «ما الذي يحتاج انتباهي الآن؟» hub (provided by TeacherPlatform) renders UNDER this page's scope
 // bar with the page's class and its single refresh: one filter and one «تحديث» for the whole page.
 const renderToday=useContext(TodaySlot);
 const [classId,setClassId]=useState("");
 const [refreshSignal,setRefreshSignal]=useState(0);
 const [studentId,setStudentId]=useState("");
 const [range,setRange]=useState<RangeKey>("all");
 // Phase 8A — the scope the teacher selected. Every analytics surface renders ONLY data loaded for exactly this key:
 // while another scope loads (or after it fails) the previous scope's numbers are never shown.
 const mode:ScopeMode=studentId?"student":classId?"class":"global";
 const scopeKey=classId+"|"+studentId+"|"+range;
 const [loaded,setLoaded]=useState<{key:string;classId:string;data:Analytics}|null>(null);
 const data=loaded?.data??null;
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState("");
 const dashboardGen=useRef(0);
 // AI advice belongs to the scope it was requested for (aiKey); a response for an older scope is dropped (aiGen).
 const [aiKey,setAiKey]=useState("");
 const aiGen=useRef(0);
 const [aiAdvice,setAiAdvice]=useState("");
 const [aiBusy,setAiBusy]=useState(false);
 const [aiError,setAiError]=useState("");
 const [assignmentResults,setAssignmentResults]=useState<AssignmentResults|null>(null);
 // Phase 8A: the student the open assignment drill was requested for ("" = the whole class). A drill is rendered only
 // for the student it belongs to, so a class drill can never appear under a student scope (or the other way round).
 const [assignmentFor,setAssignmentFor]=useState("");
 const [assignmentBusy,setAssignmentBusy]=useState(false);
 const [profile,setProfile]=useState<StudentProfile|null>(null);
 const [profileBusy,setProfileBusy]=useState(false);
 const [review,setReview]=useState<AttemptReview|null>(null);
 const [reviewBusy,setReviewBusy]=useState(false);
 const drillTriggers=useRef<Partial<Record<DrillKind,HTMLElement|null>>>({});
 // Drill panels opened for one scope never land in another: a scope change bumps the generation.
 const drillGen=useRef(0);

 // Batch 5 (F1): teacherFetch — an expired session signs the teacher out; never English or parser text.
 function teacherApi<T>(url:string):Promise<T>{return teacherFetchJson<T>(token,url,{},"تعذر تحميل البيانات.")}

 function queryString(){
  const params=new URLSearchParams();
  if(classId)params.set("classId",classId);
  if(studentId)params.set("studentId",studentId);
  if(range!=="all"){
   const days=Number(range);
   const from=new Date(Date.now()-days*24*60*60*1000);
   params.set("from",from.toISOString());
   params.set("to",new Date().toISOString());
  }
  return params.toString()?"?"+params.toString():"";
 }

 async function loadDashboard(){
  const gen=++dashboardGen.current;
  const key=scopeKey,forClass=classId;
  setLoading(true);setError("");
  try{
   const result=await teacherApi<Analytics>("/api/teacher-analytics"+queryString());
   if(gen!==dashboardGen.current)return;   // a newer scope was requested meanwhile — never overwrite it
   setLoaded({key,classId:forClass,data:result});
   drillGen.current++;setAssignmentResults(null);setReview(null);setProfile(null);
  }catch(e){if(gen===dashboardGen.current)setError(e instanceof Error?e.message:"تعذر تحميل لوحة المتابعة.");}
  finally{if(gen===dashboardGen.current)setLoading(false)}
 }

 useEffect(()=>{void loadDashboard()},[classId,studentId,range]);

 const [achievements,setAchievements]=useState<AchievementPost[]>([]);
 const [achievementsError,setAchievementsError]=useState("");
 const [noteDrafts,setNoteDrafts]=useState<Record<string,string>>({});
 const [noteBusy,setNoteBusy]=useState<string>("");

 const [achievementsLoading,setAchievementsLoading]=useState(false);
 // Only the newest scope may apply its result: a slower response for an earlier class/student is dropped.
 const achievementsGen=useRef(0);

 // «إنجازات الطلاب الأخيرة» follows the dashboard scope (class, or class + student). The server filters BEFORE its
 // newest-first cap, so a class's older achievements are not crowded out by other classes. `range` stays analytics-only.
 async function loadAchievements(scope:{classId:string;studentId:string}){
  const gen=++achievementsGen.current;
  setAchievements([]);setAchievementsError("");setAchievementsLoading(true);   // never show the previous scope's posts
  const params=new URLSearchParams();
  if(scope.classId){params.set("classId",scope.classId);if(scope.studentId)params.set("studentId",scope.studentId);}
  const query=params.toString();
  try{
   const result=await teacherApi<{ok:true;posts:AchievementPost[]}>("/api/teacher-achievement-feed"+(query?"?"+query:""));
   if(gen===achievementsGen.current)setAchievements(result.posts||[]);
  }catch(e){if(gen===achievementsGen.current)setAchievementsError(e instanceof Error?e.message:"تعذر تحميل إشعارات الإنجازات.");}
  finally{if(gen===achievementsGen.current)setAchievementsLoading(false);}
 }
 useEffect(()=>{void loadAchievements({classId,studentId})},[classId,studentId]);

 async function teacherReact(post:AchievementPost,reaction:ReactionId){
  try{
   const response=await fetch("/api/teacher-achievement-feed",{method:"POST",headers:{"Content-Type":"application/json","x-builder-token":token,"Authorization":"Bearer "+token},body:JSON.stringify({action:"react",classId:post.classId,postId:post.postId,reaction})});
   const result=await response.json() as {ok?:boolean;teacherReaction?:ReactionId|null;error?:string};
   if(!response.ok||!result.ok)throw new Error(result.error||"تعذر إرسال ردّ الفعل.");
   setAchievements(prev=>prev.map(p=>p.postId===post.postId?{...p,teacherReaction:result.teacherReaction??null}:p));
  }catch(e){setAchievementsError(e instanceof Error?e.message:"تعذر إرسال ردّ الفعل.");}
 }

 async function saveNote(post:AchievementPost){
  const note=(noteDrafts[post.postId]??post.teacherNote).trim();
  setNoteBusy(post.postId);
  try{
   const response=await fetch("/api/teacher-achievement-feed",{method:"POST",headers:{"Content-Type":"application/json","x-builder-token":token,"Authorization":"Bearer "+token},body:JSON.stringify({action:"setNote",classId:post.classId,postId:post.postId,note})});
   const result=await response.json() as {ok?:boolean;teacherNote?:string;error?:string};
   if(!response.ok||!result.ok)throw new Error(result.error||"تعذر حفظ الملاحظة.");
   setAchievements(prev=>prev.map(p=>p.postId===post.postId?{...p,teacherNote:result.teacherNote??""}:p));
   setNoteDrafts(prev=>{const next={...prev};delete next[post.postId];return next});
  }catch(e){setAchievementsError(e instanceof Error?e.message:"تعذر حفظ الملاحظة.");}
  finally{setNoteBusy("")}
 }

 /** A scope change clears every scope-bound surface at once: drill panels (and their in-flight loads) and AI advice. */
 function resetScopedUi(){
  drillGen.current++;aiGen.current++;
  setAssignmentResults(null);setProfile(null);setReview(null);setAssignmentBusy(false);setProfileBusy(false);setReviewBusy(false);
  setAiAdvice("");setAiError("");setAiBusy(false);setAiKey("");
 }
 // A new class (or «كل الصفوف») always drops the student: a student selection never survives a class change.
 function selectClass(id:string){setClassId(id);setStudentId("");resetScopedUi()}
 function selectStudent(id:string){setStudentId(id);resetScopedUi()}
 function selectRange(value:RangeKey){setRange(value);resetScopedUi()}

 /** The AI request carries exactly the current scope (global → no selector, class → classId, student → classId +
  *  studentId, plus the loaded period); the server recomputes that scope itself. */
 async function runAiAnalysis(){
  if(!loaded||loaded.key!==scopeKey)return;
  const gen=++aiGen.current,key=scopeKey;
  setAiBusy(true);setAiError("");setAiAdvice("");setAiKey(key);
  try{
   const payload:{classId?:string;studentId?:string;from?:string;to?:string}={};
   if(classId)payload.classId=classId;
   if(classId&&studentId)payload.studentId=studentId;
   if(loaded.data.scope.from)payload.from=loaded.data.scope.from;
   if(loaded.data.scope.to)payload.to=loaded.data.scope.to;
   const response=await fetch("/api/teacher-analytics-ai",{method:"POST",headers:{"Content-Type":"application/json","x-builder-token":token,"Authorization":"Bearer "+token},body:JSON.stringify(payload)});
   const result=await response.json() as {ok?:boolean;advice?:string;error?:string};
   if(gen!==aiGen.current)return;
   if(!response.ok||!result.ok||!result.advice)throw new Error(result.error||"تعذر إجراء التحليل الذكي.");
   setAiAdvice(result.advice);
  }catch(e){if(gen===aiGen.current)setAiError(e instanceof Error?e.message:"تعذر إجراء التحليل الذكي.");}
  finally{if(gen===aiGen.current)setAiBusy(false)}
 }

 /* Focus bookkeeping for the drill panels: remember the control that opened a
    panel; on close return focus to it when it is still in the document. A
    filter change clears the panels without touching focus. */
 function rememberTrigger(kind:DrillKind){
  const el=typeof document!=="undefined"?document.activeElement:null;
  drillTriggers.current[kind]=el instanceof HTMLElement?el:null;
 }
 function restoreTrigger(kind:DrillKind){
  const el=drillTriggers.current[kind];
  drillTriggers.current[kind]=null;
  if(el&&el.isConnected&&typeof el.focus==="function")el.focus();
 }
 function closeAssignment(){restoreTrigger("assignment");setAssignmentResults(null);setReview(null)}
 function closeProfile(){restoreTrigger("profile");setProfile(null)}
 function closeReview(){restoreTrigger("review");setReview(null)}

 async function openAssignment(item:AssignmentTrend){
  rememberTrigger("assignment");
  const gen=drillGen.current;
  // STUDENT scope: the drill asks the server for this one student only (never the class gradebook).
  const forStudent=classId&&studentId?studentId:"";
  setAssignmentBusy(true);setError("");setReview(null);
  try{
   const params=new URLSearchParams({assignmentId:item.assignmentId});
   if(forStudent)params.set("studentId",forStudent);
   const result=await teacherApi<{ok:true}&AssignmentResults>("/api/assignment-results?"+params.toString());
   if(gen!==drillGen.current)return;
   if(forStudent&&(result.students.length!==1||result.students[0].studentId!==forStudent))throw new Error("تعذر فتح نتيجة الطالب لهذا الواجب.");
   setAssignmentResults(result);setAssignmentFor(forStudent);
  }catch(e){if(gen===drillGen.current)setError(e instanceof Error?e.message:"تعذر فتح تفاصيل الواجب.");}
  finally{if(gen===drillGen.current)setAssignmentBusy(false)}
 }

 async function openProfile(userId:string){
  rememberTrigger("profile");
  const gen=drillGen.current;
  setProfileBusy(true);setError("");
  try{
   const result=await teacherApi<{ok:true;profile:StudentProfile}>("/api/students?profileUserId="+encodeURIComponent(userId));
   if(gen===drillGen.current)setProfile(result.profile);
  }catch(e){if(gen===drillGen.current)setError(e instanceof Error?e.message:"تعذر فتح ملف الطالب.");}
  finally{if(gen===drillGen.current)setProfileBusy(false)}
 }

 async function openAttempt(assignmentId:string,studentId:string,attemptNumber:number){
  if(!review)rememberTrigger("review");
  const gen=drillGen.current;
  setReviewBusy(true);setError("");
  try{
   const params=new URLSearchParams({assignmentId,studentId,attemptNumber:String(attemptNumber)});
   const result=await teacherApi<{ok:true}&AttemptReview>("/api/assignment-review?"+params.toString());
   if(gen===drillGen.current)setReview(result);
  }catch(e){if(gen===drillGen.current)setError(e instanceof Error?e.message:"تعذر فتح تفاصيل المحاولة.");}
  finally{if(gen===drillGen.current)setReviewBusy(false)}
 }

 /** The scope caption of the page, the CSV and the AI section (one wording, derived from the current selection). */
 function scopeNames(){
  const className=data?.classes.find(item=>item.classId===classId)?.name||(loaded?.key===scopeKey?data?.scope.className:"")||"";
  const roster=loaded&&loaded.classId===classId&&classId?loaded.data.students:[];
  const studentName=roster.find(item=>item.userId===studentId)?.displayName||(loaded?.key===scopeKey?data?.scope.studentName||data?.studentDetail?.displayName:"")||"";
  return {className,studentName,roster};
 }

 function exportCsv(){
  if(!loaded||loaded.key!==scopeKey)return;   // never export another scope's figures
  const d=loaded.data;
  const {className,studentName}=scopeNames();
  const student=mode==="student";
  const scopeRow=mode==="global"?"كل الصفوف / جميع الطلاب":mode==="class"?className:"الطالب: "+studentName+" / الصف: "+className;
  const rows:string[][]=[
   ["Tadris+ - Teacher Analytics"],
   ["النطاق",scopeRow],
   ["تاريخ التقرير",fmtDate(d.generatedAt)],
   [],
   ["المؤشر","القيمة"],
   ["الطلاب",String(d.kpis.activeStudents)],
   ["متوسط العلامات",fmtPct(d.kpis.average)],
   ["نسبة التسليم",fmtPct(d.kpis.completionRate)],
   ["يحتاجون متابعة",String(d.kpis.followUpStudents)],
   ["واجبات منشورة",String(d.kpis.publishedAssignments)],
   ["تسليمات ناقصة",String(d.kpis.missingSubmissions)],
   [],
   ["الواجب","الصف",student?"علامة الطالب":"المتوسط","التسليم","لم يسلم","مراجعة"],
   ...d.assignmentTrend.map(item=>[item.title,item.className,fmtPct(item.average),fmtPct(item.completionRate),String(item.missing),String(item.pendingReview)]),
   [],
   // Student scope: only the selected student's own follow-up row (the server never returns classmates here).
   [student?"متابعة الطالب":"طلاب يحتاجون متابعة","الصف","المعدل","ناقص","الاتجاه","السبب"],
   ...d.followUp.filter(item=>!student||item.userId===studentId).map(item=>[item.displayName,item.className,fmtPct(item.average),String(item.missing),trendText(item.trendDelta),item.reasons.join("، ")]),
   [],
   ["الموضوع","المتوسط","إجابات مصححة"],
   ...d.topicAnalytics.map(item=>[item.topic,fmtPct(item.average),String(item.gradedQuestions)]),
   // Multi-class / multi-student sections exist only where they are meaningful.
   ...(mode==="global"&&d.classComparison.length?[[],["مقارنة الصفوف","الطلاب","المتوسط","نسبة التسليم"],...d.classComparison.map(item=>[item.name,String(item.students),fmtPct(item.average),fmtPct(item.completionRate)])]:[]),
   ...(!student&&d.topImprovers.length?[[],["أفضل تحسن","الصف","التحسن"],...d.topImprovers.map(item=>[item.displayName,item.className,"+"+item.trendDelta+"%"])]:[])
  ];
  const content="﻿"+rows.map(row=>row.map(csvCell).join(",")).join("\r\n");
  const blob=new Blob([content],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download="TadrisPlus-Teacher-Analytics.csv";a.click();URL.revokeObjectURL(url);
 }

 // DC2 (owner request 2026-12-18) — the two long tables show their first rows, a quick filter and «عرض المزيد»; every row stays in the
 // document (print, CSV and search see the whole list). Hooks sit before the early returns; they read the same payload arrays.
 const [followFilter,setFollowFilter]=useState<FollowFilter>("all");
 const [assignFilter,setAssignFilter]=useState<AssignFilter>("all");
 const followRows=(data?.followUp||[]).filter(item=>followFilter==="all"||item.severity===followFilter);
 const assignRows=[...(data?.assignmentTrend||[])].reverse().filter(item=>mode==="student"||assignFilter==="all"||(assignFilter==="review"?item.pendingReview>0:item.missing>0));
 const followMore=useShowMore(followRows.length,LIST_STEP,scopeKey+"|"+followFilter);
 const assignMore=useShowMore(assignRows.length,LIST_STEP,scopeKey+"|"+assignFilter);
 const backTo=(headingId:string)=>()=>{const h=document.getElementById(headingId);h?.scrollIntoView?.({block:"start"});};

 // The live hub never waits for (or depends on) the analytics read: it renders in every state of this page.
 // Same parent and the same key in every state, so the hub is never remounted (and never re-read) when the analytics land.
 const today=renderToday?<Fragment key="today">{renderToday({classId,refreshSignal})}</Fragment>:null;
 if(!data&&loading)return <div className="analytics-dashboard eb-dash" dir="rtl">{today}<div key="state" className="analytics-loading" role="status">جارٍ بناء لوحة التحليل...</div></div>;
 if(!data)return <div className="analytics-dashboard eb-dash" dir="rtl">{today}<div key="state" className="platform-error" role="alert">{error||"لا توجد بيانات لعرضها."}</div></div>;

 const fresh=loaded?.key===scopeKey;
 const k=data.kpis;
 // Tadris+ P7-A1 — a section is shown only when the server served its widget (it computes nothing it does not send).
 const shows=(id:string)=>!Array.isArray(data.widgets)||data.widgets.includes(id);
 const scores=shows("scores.overview"),trendShown=shows("scores.trend"),classesShown=mode==="global"&&shows("classes.comparison"),topicsShown=shows("topics.performance");
 const isStudent=mode==="student";
 // 21E.2 — the accessible name + data table of each chart, from the same series the charts draw (null = empty state).
 const trendChart=trendModel(data.assignmentTrend,isStudent);
 const statusChart=submissionModel(data.submissionStatus.submitted,data.submissionStatus.missing,data.submissionStatus.pendingReview);
 const distributionChart=distributionModel(data.gradeDistribution,isStudent);
 const classChart=classComparisonModel(data.classComparison);
 const topicChart=topicModel(data.topicAnalytics);
 const {className:scopeClassName,studentName:scopeStudentName,roster}=scopeNames();
 const scopeCaption=mode==="global"?"كل الصفوف · جميع الطلاب":mode==="class"?"الصف: "+scopeClassName+" · جميع طلاب الصف":"الطالب: "+scopeStudentName+" · الصف: "+scopeClassName;
 const hasDrill=fresh&&Boolean(assignmentResults||profile||review||assignmentBusy||profileBusy||reviewBusy);
 const aiVisible=aiKey===scopeKey;
 const aiLabel=mode==="global"?"تحليل البيانات العامة واستخلاص العبر":mode==="class"?"تحليل بيانات الصف واستخلاص العبر":"تحليل بيانات الطالب واستخلاص العبر";
 const aiDescription=mode==="global"?"يحلل الذكاء الاصطناعي بيانات كل الصفوف وجميع الطلاب ويقترح خطوات عملية للتطوير.":mode==="class"?"يحلل الذكاء الاصطناعي بيانات الصف "+scopeClassName+" وجميع طلابه فقط ويقترح خطوات عملية للتطوير.":"يحلل الذكاء الاصطناعي بيانات الطالب "+scopeStudentName+" وحده (الصف "+scopeClassName+") ويقترح خطوات عملية لمساعدته.";

 /* "Needs attention" — four locked categories. Counts come straight from the
    KPI payload; item lists reuse the same payload arrays the sections below
    render (followUp is already limited to high/medium by the backend). */
 const pendingItems=data.assignmentTrend.filter(item=>item.pendingReview>0).map(item=>({key:item.assignmentId,label:item.title,meta:`${item.pendingReview} بانتظار التصحيح · ${item.className}`,onOpen:()=>void openAssignment(item)}));
 const urgentItems=data.followUp.filter(item=>item.severity==="high").map(item=>({key:item.userId,label:item.displayName,meta:`${item.className} · المعدل ${fmtPct(item.average)} · ناقص ${item.missing}`,onOpen:()=>void openProfile(item.userId)}));
 const missingItems=data.assignmentTrend.filter(item=>item.missing>0).map(item=>({key:item.assignmentId,label:item.title,meta:isStudent?`لم يُسلّم · ${item.className}`:`${item.missing} لم يُسلّموا · ${item.className}`,onOpen:()=>void openAssignment(item)}));
 const neverLoggedItems=data.followUp.filter(item=>!item.lastLoginAt).map(item=>({key:item.userId,label:item.displayName,meta:item.className,onOpen:()=>void openProfile(item.userId)}));

 // DC1 — a KPI figure leads to the list it counts on this page: the figure is ONE button stretched over its tile (CSS, the
 // project dashboard's PC6 pattern); it scrolls to that card or section, focuses its heading and flashes it briefly. Navigation
 // within the page only: nothing is read or written.
 const jumpTo=(headingId:string)=>{
  const h=document.getElementById(headingId);if(!h)return;
  const box=h.closest(".eb-attention-card,.eb-dash-section") as HTMLElement|null;
  const reduce=typeof window.matchMedia==="function"&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  (box||h).scrollIntoView?.({block:"start",behavior:reduce?"auto":"smooth"});
  if(!h.hasAttribute("tabindex"))h.setAttribute("tabindex","-1");
  h.focus({preventScroll:true});
  if(box){box.classList.remove("is-flash");void box.offsetWidth;box.classList.add("is-flash");window.setTimeout(()=>box.classList.remove("is-flash"),1600);}
 };
 const kpiGo=(value:ReactNode,label:string,target:string,headingId:string)=><button type="button" className="eb-dc-stat-go" aria-label={label+": "+String(value)+" — "+target} onClick={()=>jumpTo(headingId)}>{value}<IconChevronBack size={14} aria-hidden="true"/></button>;
 const followUpShown=!isStudent&&shows("students.followUp");
 const rangeButton=(value:RangeKey,label:string)=><button type="button" className={range===value?"active":""} aria-pressed={range===value} onClick={()=>selectRange(value)}>{label}</button>;
 const insightIcon=(tone:Insight["tone"])=>tone==="success"?<IconCheck size={16}/>:tone==="warning"?<IconWarning size={16}/>:<IconInfo size={16}/>;
 const adviceBlock=(text:string)=><div className="analytics-ai-advice">{text.split(/\n+/).filter(Boolean).map((line,index)=><p key={index}>{line}</p>)}</div>;
 const detail=isStudent?data.studentDetail:null;

 return <div className="analytics-dashboard eb-dash" dir="rtl" data-scope-mode={mode}>
  <section className="eb-dash-toolbar" aria-label="أدوات لوحة المتابعة">
   <div className="eb-dash-filters">
    <label className="eb-dash-field">الصف<select value={classId} onChange={(e:{target:{value:string}})=>selectClass(e.target.value)}><option value="">كل الصفوف</option>{data.classes.filter(item=>item.active).map(item=><option key={item.classId} value={item.classId}>{item.name} · {item.grade||"—"}</option>)}</select></label>
    {classId&&<label className="eb-dash-field">الطالب<select value={studentId} onChange={(e:{target:{value:string}})=>selectStudent(e.target.value)}><option value="">كل طلاب الصف</option>{roster.map(item=><option key={item.userId} value={item.userId}>{item.displayName}</option>)}</select></label>}
    <div className="eb-dash-field"><span id="eb-dash-range-label">الفترة</span><div className="analytics-segmented" role="group" aria-labelledby="eb-dash-range-label">{rangeButton("all","كل الفترة")}{rangeButton("30","30 يومًا")}{rangeButton("90","90 يومًا")}{rangeButton("365","سنة")}</div></div>
   </div>
   <div className="eb-dash-scope"><strong data-testid="dashboard-scope-caption">{scopeCaption}</strong>{fresh&&<span>آخر تحديث: {fmtDate(data.generatedAt)}</span>}</div>
   <div className="eb-dash-actions">
    <button type="button" className="eb-toolbar-button" onClick={()=>{setRefreshSignal(n=>n+1);void loadDashboard()}} disabled={loading}><IconRefresh size={16}/>تحديث</button>
    <button type="button" className="eb-toolbar-button" onClick={exportCsv} disabled={!fresh}><IconDownload size={16}/>تصدير CSV</button>
    <button type="button" className="eb-toolbar-button" onClick={()=>window.print()}><IconPrint size={16}/>طباعة</button>
   </div>
  </section>

  {today}
  {error&&<div className="platform-error" role="alert">{error}</div>}
  {!fresh&&loading&&<div className="analytics-loading" role="status">جارٍ تحميل بيانات النطاق المحدد...</div>}

  {fresh&&<div className={"eb-dash-layout"+(hasDrill?" has-drill":"")}>
  <div className="eb-dash-main">

  {detail&&<section className="eb-dash-section eb-student-focus" aria-labelledby="eb-student-focus-title">
   <SectionHeader level={2} id="eb-student-focus-title" title={detail.displayName} description={"تركيز على طالب واحد · "+detail.className}/>
   <div className="analytics-mini-kpis"><span>المعدل <b>{fmtPct(detail.average)}</b></span><span>مكتملة <b>{detail.completed}/{detail.assigned}</b></span><span>ناقصة <b>{detail.missing}</b></span><span>الاتجاه <b>{trendIcon(detail.trendDelta)} {trendText(detail.trendDelta)}</b></span></div>
   {detail.reasons&&detail.reasons.length>0&&<p className="eb-student-focus-reasons">مؤشرات المتابعة: {detail.reasons.join("، ")}</p>}
  </section>}

  <section className="eb-dash-section eb-dash-kpis" aria-labelledby="eb-kpis-title">
   <h2 id="eb-kpis-title" className="eb-visually-hidden">المؤشرات الرئيسية</h2>
   <div className="eb-stat-grid is-primary">
    {scores&&<StatCard primary label={isStudent?"معدل الطالب":"متوسط العلامات"} value={fmtPct(k.average)} hint={k.highest===null?"لا توجد نتائج":"أعلى "+fmtPct(k.highest)+" · أدنى "+fmtPct(k.lowest)} icon={<IconGraduation size={18}/>}/>}
    {scores&&<StatCard primary label="نسبة التسليم" value={kpiGo(fmtPct(k.completionRate),"نسبة التسليم","اعرض التسليمات الناقصة","eb-attention-missing")} hint={`${k.submissions} من ${k.expectedSubmissions} حالة متوقعة`} tone="info" icon={<IconCheck size={18}/>}/>}
    {isStudent
     ?<StatCard primary label="يحتاج متابعة" value={k.followUpStudents?"نعم":"لا"} hint={k.neverLogged?"لم يسجل الدخول بعد":"سجّل الدخول"} tone="attention" icon={<IconUser size={18}/>}/>
     :<StatCard primary label="يحتاجون متابعة" value={kpiGo(k.followUpStudents,"يحتاجون متابعة",followUpShown?"اعرض قائمة المتابعة":"اعرض الحالات العاجلة",followUpShown?"eb-followup-title":"eb-attention-urgent")} hint={`${k.neverLogged} لم يسجلوا الدخول`} tone="attention" icon={<IconUser size={18}/>}/>}
    {scores&&<StatCard primary label="بانتظار التصحيح" value={kpiGo(k.pendingReview,"بانتظار التصحيح","اعرض ما ينتظر التصحيح","eb-attention-pending")} hint={`من ${k.submissions} تسليمًا`} tone="danger" icon={<IconAssignments size={18}/>}/>}
   </div>
   <div className="eb-stat-grid is-secondary">
    <StatCard label="الطلاب الفعّالون" value={k.activeStudents} hint={mode==="global"?k.activeClasses+" صفوف فعّالة":mode==="class"?"في الصف المختار":"الطالب المختار فقط"}/>
    {scores&&<StatCard label="واجبات منشورة" value={k.publishedAssignments} hint="ضمن النطاق الحالي"/>}
    {trendShown&&<StatCard label="اتجاه الأداء" value={trendIcon(k.performanceChange)+" "+fmtPct(Math.abs(k.performanceChange))} hint={trendText(k.performanceChange)+" مقارنة بالواجبات السابقة"} tone={k.performanceChange<0?"danger":"success"}/>}
   </div>
  </section>

  <section className="eb-dash-section" aria-labelledby="eb-attention-title">
   <SectionHeader level={2} id="eb-attention-title" title="يحتاج إلى انتباهك" description="من نتائج الصف والفترة المحددين أعلاه · أربع فئات مرتّبة حسب الأولوية"/>
   <div className="eb-attention-grid">
    {scores&&<AttentionCard id="eb-attention-pending" title="بانتظار التصحيح" count={k.pendingReview} tone="danger" icon={<IconAssignments size={18}/>} items={pendingItems} empty="لا توجد تسليمات بانتظار التصحيح"/>}
    <AttentionCard id="eb-attention-urgent" title={isStudent?"حالة عاجلة":"طلاب في حالة عاجلة"} count={urgentItems.length} tone="danger" icon={<IconWarning size={18}/>} items={urgentItems} empty="لا توجد حالات عاجلة"/>
    {scores&&<AttentionCard id="eb-attention-missing" title="تسليمات ناقصة" count={k.missingSubmissions} tone="attention" icon={<IconInfo size={18}/>} items={missingItems} empty="لا توجد تسليمات ناقصة"/>}
    <AttentionCard id="eb-attention-never" title={isStudent?"لم يسجّل الدخول":"لم يسجّلوا الدخول"} count={k.neverLogged} tone="info" icon={<IconLogout size={18}/>} items={neverLoggedItems} empty={isStudent?"سجّل الطالب الدخول":"جميع الطلاب سجّلوا الدخول"}/>
   </div>
  </section>

  {(scores||trendShown||classesShown||topicsShown)&&<section className="eb-dash-section" aria-labelledby="eb-trends-title">
   <SectionHeader level={2} id="eb-trends-title" title="الاتجاهات والتحليلات"/>
   <div className="eb-chart-grid">
    {trendShown&&<ChartCard className="analytics-card eb-span-2" title={isStudent?"حركة علامات الطالب":"تطور متوسط الأداء"} ariaLabel={trendChart?.summary} table={trendChart?.table||EMPTY_TABLE} actions={<span className="analytics-chip">آخر {data.assignmentTrend.length} واجبات</span>} empty={trendChart?undefined:emptyChart(isStudent?"تظهر حركة العلامات بعد توفر نتيجتين على الأقل لهذا الطالب.":"تظهر حركة الأداء بعد توفر نتيجتين على الأقل.")}><LineChart items={data.assignmentTrend} student={isStudent}/></ChartCard>}
    {scores&&<ChartCard className="analytics-card" title={isStudent?"حالة تسليم الطالب":"حالة التسليم"} ariaLabel={statusChart.summary} table={statusChart.table}><DonutChart submitted={data.submissionStatus.submitted} missing={data.submissionStatus.missing} pendingReview={data.submissionStatus.pendingReview}/></ChartCard>}
    {scores&&<ChartCard className="analytics-card" title={isStudent?"توزيع علامات الطالب":"توزيع العلامات"} ariaLabel={distributionChart?.summary} table={distributionChart?.table||EMPTY_TABLE} empty={distributionChart?undefined:emptyChart("لا توجد علامات بعد.")}><GradeDistributionChart items={data.gradeDistribution} student={isStudent}/></ChartCard>}
    {classesShown&&<ChartCard className="analytics-card" title="مقارنة الصفوف" description="اختر صفًا لعرض تفاصيله" ariaLabel={classChart?.summary} table={classChart?.table||EMPTY_TABLE} empty={classChart?undefined:emptyChart("لا توجد بيانات صفوف بعد.")} after={<ClassPicker items={data.classComparison} selectedClassId={classId} onSelect={selectClass}/>}><ClassComparisonChart items={data.classComparison} onSelect={selectClass}/></ChartCard>}
    {topicsShown&&<ChartCard className="analytics-card" title={isStudent?"الموضوعات لهذا الطالب":"الأداء حسب الموضوع"} ariaLabel={topicChart?.summary} table={topicChart?.table||EMPTY_TABLE} actions={<span className="analytics-chip">الأضعف أولًا</span>} empty={topicChart?undefined:emptyChart("ستظهر تحليلات الموضوعات بعد وجود إجابات مصححة.")}><TopicChart items={data.topicAnalytics}/></ChartCard>}
   </div>
  </section>}

  {followUpShown&&<section className="eb-dash-section eb-dc-follow" aria-labelledby="eb-followup-title">
   <SectionHeader level={2} id="eb-followup-title" title="طلاب يحتاجون متابعة" count={data.followUp.length} description="عاجل: يحتاج تدخلًا فوريًا · متابعة: يحتاج مراقبة"/>
   <div className="eb-followup-grid">
    <div className="eb-span-2 eb-dc-list">
     {data.followUp.length>0&&<div className="eb-dc-list-tools"><FilterPills label="تصفية طلاب المتابعة" value={followFilter} onChange={setFollowFilter} options={[{key:"all",text:"الكل",count:data.followUp.length},{key:"high",text:"عاجل",count:data.followUp.filter(item=>item.severity==="high").length,tone:"danger"},{key:"medium",text:"متابعة",count:data.followUp.filter(item=>item.severity==="medium").length,tone:"attention"}]}/></div>}
     <article className="analytics-card is-flush eb-dc-list-card"><div className="students-table-wrap"><table id="eb-followup-table" className="students-table analytics-table eb-dc-table"><thead><tr><th>الطالب</th><th>الصف</th><th>المعدل</th><th>غير مسلّم</th><th>الاتجاه</th><th>السبب</th><th>الحالة</th></tr></thead><tbody>{followRows.map((item,index)=><tr key={item.userId} className={"eb-dc-row"+followMore.beyondClass(index)} data-severity={item.severity}><td><div className="eb-dc-person"><span className="eb-dc-avatar" aria-hidden="true" data-initials={nameInitials(item.displayName)}/><div className="eb-dc-person-text"><button type="button" className="analytics-link" onClick={()=>void openProfile(item.userId)}>{item.displayName}</button><small>{maskIdentity(item.identityNumber)}</small></div></div></td><td>{item.className}</td><td><span className="eb-dc-score">{fmtPct(item.average)}{item.average!==null&&cellMeter(item.average)}</span></td><td><span className="eb-dc-missing" data-zero={item.missing===0||undefined}>{item.missing}</span></td><td><span className={"analytics-trend-badge "+item.trend}>{trendIcon(item.trendDelta)} {trendText(item.trendDelta)} {item.trendDelta?Math.abs(item.trendDelta)+"%":""}</span></td><td>{item.reasons.join("، ")}</td><td><span className={"analytics-risk "+item.severity}>{item.severity==="high"?"عاجل":"متابعة"}</span></td></tr>)}{!data.followUp.length&&<tr><td colSpan={7}>لا توجد حالات متابعة بارزة ضمن النطاق الحالي.</td></tr>}{data.followUp.length>0&&!followRows.length&&<tr><td colSpan={7}>لا يوجد طلاب في هذا التصنيف ضمن النطاق الحالي.</td></tr>}</tbody></table></div></article>
     <ShowMoreBar state={followMore} label="طلاب يحتاجون متابعة" controls="eb-followup-table" noun="طالبًا" onCollapse={backTo("eb-followup-title")}/>
    </div>
    {shows("students.improvers")&&<article className="analytics-card eb-dc-improvers"><SectionHeader level={3} title="أفضل تحسن"/><div className="analytics-improvers">{data.topImprovers.map((item,index)=><button type="button" key={item.userId} data-rank={index<3?index+1:undefined} onClick={()=>void openProfile(item.userId)}><span className="analytics-rank">{index+1}</span><div><strong>{item.displayName}</strong><small>{item.className}</small></div><b>↑ {item.trendDelta}%</b></button>)}{!data.topImprovers.length&&<div className="analytics-empty-chart">نحتاج نتائج متتابعة أكثر لقياس التحسن.</div>}</div></article>}
   </div>
  </section>}

  {trendShown&&<section className="eb-dash-section eb-dash-panel eb-dc-assign" aria-labelledby="eb-assignments-title">
   <SectionHeader level={2} id="eb-assignments-title" title={isStudent?"واجبات الطالب":"متابعة الواجبات"} description={isStudent?"افتح أي واجب لعرض نتيجة الطالب ومحاولاته":"افتح أي واجب لعرض نتائج طلابه ومحاولاتهم"}/>
   <div className="eb-dc-list">
    {!isStudent&&data.assignmentTrend.length>0&&<div className="eb-dc-list-tools"><FilterPills label="تصفية الواجبات" value={assignFilter} onChange={setAssignFilter} options={[{key:"all",text:"الكل",count:data.assignmentTrend.length},{key:"review",text:"تنتظر المراجعة",count:data.assignmentTrend.filter(item=>item.pendingReview>0).length,tone:"danger"},{key:"missing",text:"لم يكتمل التسليم",count:data.assignmentTrend.filter(item=>item.missing>0).length,tone:"attention"}]}/></div>}
    <article className="analytics-card is-flush eb-dc-list-card"><div className="students-table-wrap"><table id="eb-assignments-table" className="students-table analytics-table eb-dc-table"><thead><tr><th>الواجب</th><th>الصف</th><th>{isStudent?"العلامة":"المتوسط"}</th><th>{isStudent?"الحالة":"التسليم"}</th>{!isStudent&&<th>غير مسلّم</th>}<th>مراجعة</th><th>الموعد</th></tr></thead><tbody>{assignRows.map((item,index)=><tr key={item.assignmentId} className={"eb-dc-row"+assignMore.beyondClass(index)} data-review={item.pendingReview>0||undefined}><td><button type="button" className="analytics-link" onClick={()=>void openAssignment(item)}>{item.title}</button></td><td>{item.className}</td><td><span className="eb-dc-score">{fmtPct(item.average)}{item.average!==null&&cellMeter(item.average)}</span></td><td>{isStudent?(item.submitted?"تم التسليم":"لم يُسلّم"):<span className="eb-dc-score">{fmtPct(item.completionRate)}{cellMeter(item.completionRate)}</span>}</td>{!isStudent&&<td><span className="eb-dc-missing" data-zero={item.missing===0||undefined}>{item.missing}</span></td>}<td>{isStudent?(item.pendingReview?"بانتظار التصحيح":"—"):<span className="eb-dc-review" data-zero={item.pendingReview===0||undefined}>{item.pendingReview}</span>}</td><td className="eb-dc-date">{item.dueAt?fmtDate(item.dueAt):"—"}</td></tr>)}{!data.assignmentTrend.length&&<tr><td colSpan={isStudent?6:7}>لا توجد واجبات منشورة ضمن النطاق الحالي.</td></tr>}{data.assignmentTrend.length>0&&!assignRows.length&&<tr><td colSpan={isStudent?6:7}>لا توجد واجبات في هذا التصنيف ضمن النطاق الحالي.</td></tr>}</tbody></table></div></article>
    <ShowMoreBar state={assignMore} label={isStudent?"واجبات الطالب":"متابعة الواجبات"} controls="eb-assignments-table" noun="واجبًا" onCollapse={backTo("eb-assignments-title")}/>
   </div>
  </section>}

  {shows("insights")&&<section className="eb-dash-section eb-dash-panel" aria-labelledby="eb-insights-title">
   <SectionHeader level={2} id="eb-insights-title" title="مؤشرات ذكية للمعلم"/>
   <article className="analytics-card"><div className="analytics-insights">{data.insights.map((item,index)=><article key={index} className={"analytics-insight "+item.tone}><div className="analytics-insight-icon" aria-hidden="true">{insightIcon(item.tone)}</div><div><strong>{item.title}</strong><p>{item.text}</p></div></article>)}{!data.insights.length&&<div className="analytics-empty-chart">لا توجد مؤشرات ضمن النطاق الحالي.</div>}</div></article>
  </section>}

  <section className="eb-dash-section eb-dash-panel" aria-labelledby="eb-achievements-title">
   <SectionHeader level={2} id="eb-achievements-title" title="إنجازات الطلاب الأخيرة" count={achievements.length>0?achievements.length:undefined}/>
   <article className="analytics-card achievement-notify-card">{achievementsError&&<div className="platform-error" role="alert">{achievementsError}</div>}<div className="achievement-notify-list">{achievements.map(post=><article key={post.postId} className="achievement-notify-item" data-event-type={eventTypeOf(post)}><AchievementIcon post={post}/><div className="achievement-notify-body"><AchievementText post={post}/><div className="achievement-reaction-row">{REACTIONS.map(r=><button key={r.id} type="button" className={"achievement-reaction"+(post.teacherReaction===r.id?" active":"")} title={r.label} aria-label={r.label} aria-pressed={post.teacherReaction===r.id} onClick={()=>void teacherReact(post,r.id)}>{r.emoji} {post.reactionCounts[r.id]>0?post.reactionCounts[r.id]:""}</button>)}</div><div className="achievement-note-row"><input type="text" aria-label="كلمة تشجيع" placeholder="اكتب كلمة تشجيع..." maxLength={200} value={noteDrafts[post.postId]??post.teacherNote} onChange={e=>setNoteDrafts(prev=>({...prev,[post.postId]:e.target.value}))}/><button type="button" onClick={()=>void saveNote(post)} disabled={noteBusy===post.postId}>{noteBusy===post.postId?"جارٍ الإرسال...":"إرسال"}</button></div></div></article>)}{!achievements.length&&!achievementsLoading&&!achievementsError&&<div className="analytics-empty-chart">لا توجد إنجازات بعد.</div>}{achievementsLoading&&<div className="analytics-empty-chart" role="status">جارٍ تحميل الإنجازات...</div>}</div></article>
  </section>

  {scores&&mayAi&&<section className="eb-dash-section eb-dash-panel" aria-labelledby="eb-ai-title">
   <SectionHeader level={2} id="eb-ai-title" title={aiLabel} description={aiDescription}/>
   <article className="analytics-card"><button type="button" className="analytics-ai-button primary" onClick={()=>void runAiAnalysis()} disabled={aiBusy}><IconSparkles size={16}/>{aiBusy&&aiVisible?"جارٍ التحليل...":aiLabel}</button>{aiError&&aiVisible&&<div className="platform-error" role="alert">{aiError}</div>}{aiAdvice&&aiVisible&&adviceBlock(aiAdvice)}</article>
  </section>}

  </div>

  {hasDrill&&<div className="eb-drill-dock" aria-label="التفاصيل">
   {assignmentBusy&&<div className="analytics-loading" role="status">جارٍ تحميل تفاصيل الواجب...</div>}
   {assignmentResults&&!isStudent&&assignmentFor===""&&<DashboardDrillPanel kind="assignment" title={assignmentResults.assignment.title} subtitle="من الواجب إلى الطالب إلى المحاولة إلى السؤال" onClose={closeAssignment}>
    <div className="analytics-mini-kpis"><span>المتوسط <b>{fmtPct(assignmentResults.stats.average)}</b></span><span>سلّموا <b>{assignmentResults.stats.submitted}/{assignmentResults.stats.students}</b></span><span>مراجعة <b>{assignmentResults.stats.pendingReview}</b></span><span>أعلى <b>{fmtPct(assignmentResults.stats.highest)}</b></span></div>
    <div className="eb-drill-actions"><button type="button" className="eb-button is-small" onClick={()=>downloadCsv(exportFilename("TadrisPlus-نتائج-الواجب",assignmentResults.assignment.title),assignmentResultsCsvRows(assignmentResults))} disabled={!assignmentResults.students.length}><IconDownload size={16} aria-hidden="true"/>تصدير نتائج الواجب (CSV)</button></div>
    <div className="students-table-wrap"><table className="students-table analytics-table"><thead><tr><th>الطالب</th><th>المحاولات</th><th>آخر علامة</th><th>الحالة</th><th>فتح محاولة</th></tr></thead><tbody>{assignmentResults.students.map(student=><tr key={student.studentId}><td><button type="button" className="analytics-link" onClick={()=>void openProfile(student.studentId)}>{student.studentName}</button></td><td>{student.attemptsUsed}/{student.allowedAttempts}</td><td>{student.latestResult?fmtPct(student.latestResult.percentage):"—"}</td><td>{!student.latestResult?"لم يسلّم":resolveGradingStatus(student.latestResult)==="final"?"مصحح":"يحتاج مراجعة"}</td><td><div className="analytics-attempt-buttons">{student.attempts.map(attempt=><button type="button" key={attempt.attemptNumber} onClick={()=>void openAttempt(assignmentResults.assignment.assignmentId,student.studentId,attempt.attemptNumber)}>#{attempt.attemptNumber} · {fmtPct(attempt.percentage)}</button>)}</div></td></tr>)}</tbody></table></div>
   </DashboardDrillPanel>}
   {assignmentResults&&isStudent&&assignmentFor===studentId&&(()=>{
    // STUDENT scope: the selected student's own result and attempts — no classmates, no class aggregates.
    const row=assignmentResults.students.find(item=>item.studentId===studentId);
    const status=!row?.latestResult?"لم يسلّم":resolveGradingStatus(row.latestResult)==="final"?"مصحح":"يحتاج مراجعة";
    return <DashboardDrillPanel kind="assignment" title={assignmentResults.assignment.title} subtitle={"نتيجة الطالب ومحاولاته · "+(row?.studentName||"")} onClose={closeAssignment}>
     <div className="analytics-mini-kpis"><span>علامة الطالب <b>{row?.latestResult?fmtPct(row.latestResult.percentage):"—"}</b></span><span>المحاولات <b>{row?row.attemptsUsed+"/"+row.allowedAttempts:"—"}</b></span><span>الحالة <b>{status}</b></span></div>
     {row&&row.attempts.length>0
      ?<div className="analytics-attempt-buttons">{row.attempts.map(attempt=><button type="button" key={attempt.attemptNumber} onClick={()=>void openAttempt(assignmentResults.assignment.assignmentId,row.studentId,attempt.attemptNumber)}>محاولة #{attempt.attemptNumber} · {fmtPct(attempt.percentage)}</button>)}</div>
      :<p className="analytics-empty-chart">لم يسلّم الطالب هذا الواجب بعد.</p>}
    </DashboardDrillPanel>;
   })()}

   {profileBusy&&<div className="analytics-loading" role="status">جارٍ فتح ملف الطالب...</div>}
   {profile&&<DashboardDrillPanel kind="profile" title={profile.student.displayName} subtitle={(profile.classroom?.name||"—")+" · "+maskIdentity(profile.student.identityNumber)} onClose={closeProfile}>
    {!(profile.withheld||[]).includes("assignments")&&<><div className="analytics-mini-kpis"><span>المعدل <b>{fmtPct(profile.stats.average)}</b></span><span>مكتملة <b>{profile.stats.completed}/{profile.stats.assigned}</b></span><span>ناقصة <b>{profile.stats.pending}</b></span><span>آخر دخول <b>{profile.stats.lastLoginAt?fmtDate(profile.stats.lastLoginAt):"لم يدخل"}</b></span></div>
    <div className="students-table-wrap"><table className="students-table analytics-table"><thead><tr><th>الواجب</th><th>المحاولات</th><th>العلامة</th><th>النسبة</th><th>الحالة</th></tr></thead><tbody>{profile.assignments.map(item=><tr key={item.assignmentId}><td>{item.title}</td><td>{item.attemptsUsed}</td><td>{item.latestScore===null?"—":item.latestScore+"/"+item.totalMarks}</td><td>{fmtPct(item.latestPercentage)}</td><td>{item.latestScore===null?"لم يسلّم":resolveGradingStatus(item)==="final"?"مصحح":"مراجعة"}</td></tr>)}</tbody></table></div></>}
   </DashboardDrillPanel>}

   {reviewBusy&&<div className="analytics-loading" role="status">جارٍ فتح تفاصيل المحاولة...</div>}
   {review&&<DashboardDrillPanel kind="review" title={review.student.studentName+" · المحاولة #"+review.attempt.attemptNumber} subtitle={review.assignment.title+" · "+fmtPct(review.attempt.percentage)+" · "+(resolveGradingStatus(review.attempt)==="final"?"مصححة بالكامل":"تحتاج مراجعة")} onClose={closeReview}>
    <div className="analytics-attempt-buttons analytics-attempt-switcher">{review.attempts.map(attempt=><button type="button" className={attempt.attemptNumber===review.attempt.attemptNumber?"active":""} aria-pressed={attempt.attemptNumber===review.attempt.attemptNumber} key={attempt.attemptNumber} onClick={()=>void openAttempt(review.assignment.assignmentId,review.student.studentId,attempt.attemptNumber)}>محاولة #{attempt.attemptNumber} · {fmtPct(attempt.percentage)}</button>)}</div>
    <div className="students-table-wrap"><table className="students-table analytics-table"><thead><tr><th>#</th><th>السؤال</th><th>النوع</th><th>العلامة</th><th>الحالة</th></tr></thead><tbody>{review.questions.map(question=>{const score=question.manualScore??question.autoGrade?.score??0;const max=question.autoGrade?.maxMarks??question.marks;const pending=question.autoGrade?.manualReview===true&&question.autoGrade?.reviewed!==true&&question.manualScore===null;return <tr key={question.questionId}><td>{question.questionNumber}</td><td className="analytics-question-text"><QuestionTextBlock text={question.text} question={{type:question.type,questionTypeVersion:question.questionTypeVersion,structuredTable:question.structuredTable===true}}/></td><td>{question.type||"—"}</td><td>{score}/{max}</td><td>{pending?<span className="analytics-risk high">مراجعة</span>:<span className="status-active">مصحح</span>}</td></tr>})}</tbody></table></div>
    {review.attempt.teacherFeedback&&<div className="analytics-feedback"><strong>ملاحظة المعلم:</strong> {review.attempt.teacherFeedback}</div>}
   </DashboardDrillPanel>}
  </div>}
  </div>}
 </div>;
}

export default TeacherDashboard;
