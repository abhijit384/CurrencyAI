import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import { voiceRouter as router } from '@/accessibility/voiceNavigation';
import { useScan } from '@/contexts/ScanContext';
import { DepthButton } from './ui';
import { pickScanInput } from '@/scan/uploadInput';
import { colors } from '@/theme';
export function ScanUploadButtons() {
  const { beginScan }=useScan();
  const [busy,setBusy]=useState(false), [error,setError]=useState('');
  const mounted=useRef(true),locked=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const upload=async(kind:'image'|'document')=>{
    if(locked.current)return;locked.current=true;setBusy(true);setError('');
    try {
      const image=await pickScanInput(kind);if(!image||!mounted.current)return;
      const transaction=beginScan(false);transaction.own(image.uri);
      transaction.update({imageUri:image.uri,imageBase64:image.base64,imageWidth:image.width,imageHeight:image.height,geometry:{preview:{width:image.width,height:image.height},guide:{x:0,y:0,width:image.width,height:image.height},fit:'contain',mirrored:false}});
      router.push('/scan/processing');
    } catch(error){if(mounted.current)setError(error instanceof Error?error.message:'This upload could not be opened. Please choose one clear note.');}
    finally{locked.current=false;if(mounted.current)setBusy(false);}
  };
  return <View style={{gap:12,marginVertical:16}}><DepthButton disabled={busy} accessibilityLabel="Upload image of one currency note" onPress={()=>void upload('image')}>Upload Image</DepthButton><DepthButton disabled={busy} accessibilityLabel="Upload a single-page PDF document containing one currency note" onPress={()=>void upload('document')}>Upload Document</DepthButton>{busy&&<Text style={{color:colors.text}} accessibilityLiveRegion="polite">Preparing upload…</Text>}{error&&<Text style={{color:colors.text}} accessibilityRole="alert" accessibilityLiveRegion="assertive">{error}</Text>}</View>;
}
