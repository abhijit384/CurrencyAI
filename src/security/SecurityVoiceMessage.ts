import { conciseResultReasons } from '@/components/resultCopy';

export interface VoiceMessageOptions {
  recognitionConfidencePercent?: number | null;
  securityConfidence?: 'HIGH' | 'MEDIUM' | 'LOW' | string | null;
  isInvalid?: boolean;
  unsupported2000?: boolean;
  reasonMessage?: string | null;
  status?: string | null;
  reasons?: readonly string[];
}

export const securityVoiceMessage = (
  assessment?: string | null,
  denomination?: string | number | null,
  options?: VoiceMessageOptions,
): string => {
  if (assessment === 'SPECIMEN_OR_SAMPLE')
    return `${denomination ? denomination + ' rupees. ' : ''}Specimen note. This is not valid circulating currency.`;
  if (options?.isInvalid) {
    if (options.unsupported2000) {
      return 'Invalid scan. 2000 rupees is not supported by CurrencyAI.';
    }
    if (options.reasonMessage) {
      return options.reasonMessage;
    }
    return 'Invalid scan. I could not detect a supported currency note. Hold one supported note in front of the rear camera and try again.';
  }

  if (denomination) {
    if (options?.status === 'PROCESSING' || assessment === 'PROCESSING') {
      return `${denomination} rupees. Analyzing visible security features…`;
    }

    if (assessment === 'VISUALLY_CONSISTENT') {
      const reason = conciseResultReasons(options?.reasons, 1)[0];
      return `${denomination} rupees. Real.${reason ? ` ${reason.replace(/[.!?]+$/, '')}.` : ''}`;
    }
    if (assessment === 'SUSPICIOUS') {
      const reasons = conciseResultReasons(options?.reasons, 2)
        .map((reason) => reason.replace(/[.!?]+$/, ''))
        .join('. ');
      return `Warning. ${denomination} rupees. Fake.${reasons ? ` ${reasons}.` : ''}`;
    }
    if (assessment === 'UNABLE_TO_VERIFY') {
      return `${denomination} rupees. I could not verify the visible security features. Try scanning the physical note again with better lighting and hold it steady.`;
    }
    return `${denomination} rupees. Visual authenticity analysis is currently unavailable.`;
  }

  if (assessment === 'VISUALLY_CONSISTENT') {
    return 'The visible security features appear consistent with the expected note design.';
  }
  if (assessment === 'SUSPICIOUS') {
    return 'Suspicious visual features were detected. Please verify this note carefully.';
  }
  return 'I could not verify enough visible security features from this scan.';
};
