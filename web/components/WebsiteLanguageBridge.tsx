'use client';

import { useEffect } from 'react';
import { usePreferences } from '@/hooks/usePreferences';
import { localizeWebText } from '@/lib/localization';

const localeTag = { en: 'en-IN', hi: 'hi-IN', bn: 'bn-IN' } as const;
const sourceText = new WeakMap<Text, string>();
const translatedText = new WeakMap<Text, string>();
const sourceAttributes = new WeakMap<Element, Map<string, string>>();
const translatedAttributes = new WeakMap<Element, Map<string, string>>();
const textAttributes = ['aria-label', 'aria-description', 'title', 'placeholder', 'alt'];

export function WebsiteLanguageBridge() {
  const { preferences, ready } = usePreferences();
  useEffect(() => {
    if (!ready) return;
    document.documentElement.lang = localeTag[preferences.language];

    const translateText = (node: Text) => {
      const current = node.data;
      const previousTarget = translatedText.get(node);
      const original = current === previousTarget ? sourceText.get(node) ?? current : current;
      sourceText.set(node, original);
      const next = localizeWebText(original, preferences.language);
      translatedText.set(node, next);
      if (current !== next) node.data = next;
    };
    const translateElement = (element: Element) => {
      if (element.closest('script,style,textarea,code,pre,[data-no-translate]')) return;
      let originals = sourceAttributes.get(element);
      if (!originals) {
        originals = new Map();
        sourceAttributes.set(element, originals);
      }
      let translated = translatedAttributes.get(element);
      if (!translated) {
        translated = new Map();
        translatedAttributes.set(element, translated);
      }
      for (const attribute of textAttributes) {
        const current = element.getAttribute(attribute);
        if (current === null) continue;
        const previousTarget = translated.get(attribute);
        const original = current === previousTarget ? originals.get(attribute) ?? current : current;
        originals.set(attribute, original);
        const next = localizeWebText(original, preferences.language);
        translated.set(attribute, next);
        if (current !== next) element.setAttribute(attribute, next);
      }
    };
    const translateNode = (root: Node) => {
      if (root.nodeType === Node.TEXT_NODE) {
        const parent = root.parentElement;
        if (parent && !parent.closest('script,style,textarea,code,pre,[data-no-translate]')) translateText(root as Text);
        return;
      }
      if (root instanceof Element) translateElement(root);
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        if (node.nodeType === Node.TEXT_NODE) {
          const parent = node.parentElement;
          if (parent && !parent.closest('script,style,textarea,code,pre,[data-no-translate]')) translateText(node as Text);
        } else if (node instanceof Element) translateElement(node);
      }
    };
    translateNode(document.body);
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === 'characterData' && record.target instanceof Text) translateText(record.target);
        if (record.type === 'attributes' && record.target instanceof Element) translateElement(record.target);
        for (const node of record.addedNodes) translateNode(node);
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: textAttributes });
    return () => observer.disconnect();
  }, [preferences.language, ready]);
  return null;
}
