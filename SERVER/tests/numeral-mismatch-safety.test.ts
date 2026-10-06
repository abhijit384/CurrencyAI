import {readFileSync} from 'node:fs';
import {describe,it,expect,vi,afterEach} from 'vitest';
import {guardNumeralMismatch} from '../src/services/numeralMismatchSafety.js';
import {analyzeVisualSecurity} from '../src/services/visualSecurityService.js';
import {analyzeDenominationEvidence} from '../src/services/denominationEvidenceService.js';
import {env} from '../src/config/env.js';
const front={imageBase64:readFileSync(new URL('./fixtures/numeral-mismatch/new-100-user.jpg',import.meta.url)).toString('base64'),width:1280,height:558,mimeType:'image/jpeg' as const};
const quality={acceptable:true,blurScore:null,brightness:'good' as const,contrast:'good' as const,glareDetected:false,multipleNotesLikely:false,noteCoverage:null,perspectiveAcceptable:null,reasonCodes:[]};
const claim='Contradictory denomination numerals: vertical numeral on the left is 200, whereas the right numeral is 100 and text states one hundred rupees';
const suspicion={documentType:'NORMAL_BANKNOTE',assessment:'SUSPICIOUS',observations:['The design resembles a 100 rupee banknote.'],suspiciousObservations:[claim],limitations:[]};
const local=(reliability:string,values:number[])=>({denominationEvidence:{reliability,reliableDenominations:values}});
const saved={key:env.GEMINI_API_KEY,model:env.GEMINI_MODEL,security:env.GEMINI_SECURITY_MODEL};
afterEach(()=>{env.GEMINI_API_KEY=saved.key;env.GEMINI_MODEL=saved.model;env.GEMINI_SECURITY_MODEL=saved.security;vi.unstubAllGlobals();});
describe('independent numeral-contradiction safety',()=>{
 it.each([null,local('STRONG',[100]),local('WEAK',[100,200]),local('NONE',[100,200])])('does not treat uncorroborated mismatch as suspicion',ocr=>{
  const result=guardNumeralMismatch(suspicion,100,ocr);expect(result.assessment).toBe('UNABLE_TO_VERIFY');expect(result.suspiciousObservations).toEqual([]);expect(result.limitations).toContain('The claimed denomination contradiction was not independently confirmed. Visual security could not be verified.');expect(suspicion.assessment).toBe('SUSPICIOUS');
 });
 it.each([200,300])('preserves an independently corroborated %i/100 conflict',value=>{
  const evidence={...suspicion,suspiciousObservations:[`Denomination mismatch: ${value} instead of 100.`]};expect(guardNumeralMismatch(evidence,100,local('CONFLICTING',[100,value])).assessment).toBe('SUSPICIOUS');
 });
 it('does not use unrelated OCR conflict as support for the claimed 300',()=>{expect(guardNumeralMismatch({...suspicion,suspiciousObservations:['Denomination mismatch: 300 instead of 100.']},100,local('CONFLICTING',[100,200])).assessment).toBe('UNABLE_TO_VERIFY');});
 it('covers a contradiction expressed as rupee values',()=>{expect(guardNumeralMismatch({...suspicion,suspiciousObservations:['The rupee value is 200 whereas the words state 100.']},100,null).assessment).toBe('UNABLE_TO_VERIFY');});
 it('preserves other concrete security evidence',()=>{expect(guardNumeralMismatch({...suspicion,suspiciousObservations:[claim,'The issuer is printed as Children Bank of India.']},100,null).assessment).toBe('SUSPICIOUS');});
 it('pen scribbles do not corroborate a numeral conflict',()=>{expect(guardNumeralMismatch({...suspicion,suspiciousObservations:[claim,'Handwritten scribble defaces the right side.']},100,null).assessment).toBe('UNABLE_TO_VERIFY');});
 it.each(['SPECIMEN_OR_SAMPLE','UNKNOWN'])('does not override %s document policy',documentType=>{expect(guardNumeralMismatch({...suspicion,documentType},100,null).documentType).toBe(documentType);});
 it.each(['VISUALLY_CONSISTENT','UNABLE_TO_VERIFY'])('never forces %s to REAL',assessment=>{expect(guardNumeralMismatch({...suspicion,assessment},100,null).assessment).toBe(assessment);});
 it('guarded web claim cannot gain corroboration from Gemini evidence alone',()=>{expect(guardNumeralMismatch(suspicion,null,null).assessment).toBe('UNABLE_TO_VERIFY');});
 it('guards the exact uploaded photo through both service response boundaries without another request',async()=>{
  env.GEMINI_API_KEY='test-key';env.GEMINI_MODEL='gemini-3.5-flash';env.GEMINI_SECURITY_MODEL='gemini-3.5-flash';
  const wrapped=(value:unknown)=>new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(value)}]}}]}));
  const fetcher=vi.fn().mockResolvedValueOnce(wrapped({documentType:'NORMAL_BANKNOTE',denomination:100,imageQuality:'GOOD',securityAssessment:'SUSPICIOUS',observations:[],suspiciousObservations:[claim],warnings:[]})).mockResolvedValueOnce(wrapped({denominationAssessment:{denomination:100,confidence:'HIGH',visibleNumeral:'100',evidence:['Visible numeral 100.','One hundred rupees words.'],securityAssessment:suspicion},securityAssessment:suspicion}));
  vi.stubGlobal('fetch',fetcher);
  const security=await analyzeVisualSecurity({front,denomination:'100',confidence:0.99,ocr:null,quality});expect(security).toMatchObject({denomination:100,securityAssessment:'UNABLE_TO_VERIFY'});
  const output=await analyzeDenominationEvidence({front,predictions:[],ocr:null,quality},undefined,{},undefined,{verifyCapability:false});expect(output?.denominationAssessment.denomination).toBe(100);expect(output?.securityAssessment?.assessment).toBe('UNABLE_TO_VERIFY');expect(output?.denominationAssessment.securityAssessment?.assessment).toBe('UNABLE_TO_VERIFY');expect(fetcher).toHaveBeenCalledTimes(2);
  const sent=JSON.parse(fetcher.mock.calls[0]![1].body);expect(sent.contents[0].parts[1].inlineData.data).toBe(front.imageBase64);
 });
});
