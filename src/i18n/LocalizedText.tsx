import { forwardRef, useMemo, type ReactNode } from 'react';
import { Text as NativeText, type TextProps } from 'react-native';
import { useSettings } from '@/contexts/SettingsContext';
import type { Language } from './translations';
import { translateUiText } from './translateUiText';

function translateNode(node: ReactNode, language: Language): ReactNode {
  if (typeof node === 'string') return translateUiText(node, language);
  if (Array.isArray(node)) return node.map((child) => translateNode(child, language));
  return node;
}

export const LocalizedText = forwardRef<React.ComponentRef<typeof NativeText>, TextProps>(
  function LocalizedText({ children, ...props }, ref) {
    const { settings } = useSettings();
    const localizedChildren = useMemo(() => translateNode(children, settings.language), [children, settings.language]);
    return (
      <NativeText
        {...props}
        ref={ref}
        accessibilityLanguage={settings.language === 'hi' ? 'hi-IN' : settings.language === 'bn' ? 'bn-IN' : 'en-IN'}
      >
        {localizedChildren}
      </NativeText>
    );
  },
);
