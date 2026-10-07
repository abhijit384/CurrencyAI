import { requireOptionalNativeModule } from 'expo';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
export const UPLOAD_LIMIT = 12*1024*1024;
export function validateUploadSize(size?: number) {
  if(size!==undefined && (size<=0 || size>UPLOAD_LIMIT))throw new Error('Choose a non-empty image or PDF smaller than 12 MB.');
}
export async function pickScanInput(kind:'image'|'document') {
  let uri:string;
  if(kind==='image') {
    const selected=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsMultipleSelection:false,quality:1});
    if(selected.canceled)return null;
    const asset=selected.assets[0]!; validateUploadSize(asset.fileSize); uri=asset.uri;
  } else {
    const selected=await DocumentPicker.getDocumentAsync({type:'application/pdf',multiple:false,copyToCacheDirectory:true});
    if(selected.canceled)return null;
    const asset=selected.assets[0]!;validateUploadSize(asset.size);
    const native=requireOptionalNativeModule<{renderPdf(uri:string):Promise<{uri:string;width:number;height:number}>}>('CurrencyOCR');
    if(!native?.renderPdf)throw new Error('Document upload requires the updated CurrencyAI native build.');
    const rendered=await native.renderPdf(asset.uri); uri=rendered.uri;
  }
  const rendered=await ImageManipulator.manipulate(uri).renderAsync();
  const image=await rendered.saveAsync({format:SaveFormat.JPEG,compress:.95,base64:true});
  return {uri:image.uri,width:image.width,height:image.height,base64:image.base64??null};
}
