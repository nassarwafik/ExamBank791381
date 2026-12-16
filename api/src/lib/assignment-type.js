"use strict";
// Assignment type (owner decision 2026-12-16, docs/enterprise-assignment-type-p4.md): an optional LABEL on an assignment —
// «واجب بيتي» / «اختبار قصير» / «اختبار» / «تدريب». It organises and informs; it never decides a grade, an attempt, a timer,
// a release or an access check. An assignment created before this field exists simply has none (no migration).
const ASSIGNMENT_TYPES=Object.freeze(["homework","quiz","exam","practice"]);

// The stored type of an assignment document, or "" when it has none (or holds anything unknown — never guessed).
function assignmentTypeOf(a){
 const t=a&&typeof a.assignmentType==="string"?a.assignmentType:"";
 return ASSIGNMENT_TYPES.includes(t)?t:"";
}

// A teacher's input. Omitted / null / "" → no type. One of the four values → that value. Anything else is REJECTED
// (never coerced to a default), like the attempt policy and the results release.
function parseAssignmentTypeInput(v){
 if(v===undefined||v===null||v==="")return {ok:true,value:""};
 if(typeof v==="string"&&ASSIGNMENT_TYPES.includes(v))return {ok:true,value:v};
 return {ok:false,error:"نوع الواجب غير صالح."};
}

module.exports={ASSIGNMENT_TYPES,assignmentTypeOf,parseAssignmentTypeInput};
