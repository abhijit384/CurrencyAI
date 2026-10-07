import {describe,it,expect} from 'vitest';
import {guardNumeralMismatch} from '../SERVER/src/services/numeralMismatchSafety';
import {applySecurityEvidence} from '@/security/SecurityDecisionEngine';
import type {RecognitionDecision} from '@/types/recognition';
const decision:RecognitionDecision={status:'SUCCESS',finalDenomination:'100',confidenceLevel:'HIGH',reasonCodes:[],needsRetake:false,predictionMode:'on-device',isDemo:false,visualSecurity:{status:'ANALYSIS_UNAVAILABLE',message:'',features:[]}};
describe('mobile consumes guarded numeral mismatch without losing local success',()=>{
 it.each(['200','300'])('preserves strongly resolved ₹100 despite a Gemini-only %s claim',value=>{
  const guarded=guardNumeralMismatch({documentType:'NORMAL_BANKNOTE',denomination:100,imageQuality:'GOOD',securityAssessment:'SUSPICIOUS',observations:[],suspiciousObservations:[`Contradictory denomination numerals: ${value} instead of 100.`],warnings:[]},100,null);
  const result=applySecurityEvidence(decision,guarded);
  expect(result.status).toBe('SUCCESS');expect(result.finalDenomination).toBe('100');expect(result.confidenceLevel).toBe('HIGH');expect(result.visualSecurity.assessment).toBe('UNABLE_TO_VERIFY');expect(result.securityAssessment?.assessment).toBe('UNABLE_TO_VERIFY');
 });
 it('keeps independently supported numeral conflict suspicious',()=>{
  const guarded=guardNumeralMismatch({documentType:'NORMAL_BANKNOTE',denomination:100,imageQuality:'GOOD',securityAssessment:'SUSPICIOUS',observations:[],suspiciousObservations:['Denomination contradiction: 200 instead of 100.'],warnings:[]},100,{denominationEvidence:{reliability:'CONFLICTING',reliableDenominations:[100,200]}});
  expect(applySecurityEvidence(decision,guarded).visualSecurity.assessment).toBe('SUSPICIOUS');
 });
});
