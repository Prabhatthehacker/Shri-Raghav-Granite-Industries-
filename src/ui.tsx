import React from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useData } from './state/store';

export const C = { bg: '#121417', card: '#1c2026', card2: '#252b33', line: '#2f3640', text: '#e8ebef', dim: '#8b95a1', accent: '#f2a33a', good: '#3ecf8e', bad: '#ef5b5b', info: '#4aa3ff' };

export function Screen({ children, scroll = true, top = true }: { children: React.ReactNode; scroll?: boolean; top?: boolean }) {
  const body = scroll ? <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">{children}</ScrollView> : <View style={{ flex: 1, padding: 14 }}>{children}</View>;
  return <SafeAreaView edges={top ? ['top'] : []} style={{ flex: 1, backgroundColor: C.bg }}>{body}</SafeAreaView>;
}
export const H = ({ children }: { children: React.ReactNode }) => <Text style={{ color: C.text, fontSize: 22, fontWeight: '700', marginBottom: 12 }}>{children}</Text>;
export const Card = ({ title, children }: { title?: string; children: React.ReactNode }) => (
  <View style={{ backgroundColor: C.card, borderRadius: 12, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: C.line }}>
    {title ? <Text style={{ color: C.accent, fontWeight: '700', marginBottom: 8, letterSpacing: 0.5 }}>{title.toUpperCase()}</Text> : null}
    {children}
  </View>
);
export const Grid = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>{children}</View>;
export const Stat = ({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' | 'info' }) => (
  <View style={{ width: '48.5%', backgroundColor: C.card, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: C.line }}>
    <Text style={{ color: C.dim, fontSize: 12 }}>{label}</Text>
    <Text style={{ color: tone ? C[tone] : C.text, fontSize: 18, fontWeight: '700', marginTop: 4 }}>{value}</Text>
  </View>
);
export const Line = ({ left, sub, right, rightColor }: { left: string; sub?: string; right?: string; rightColor?: string }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line }}>
    <View style={{ flex: 1, paddingRight: 8 }}><Text style={{ color: C.text }}>{left}</Text>{sub ? <Text style={{ color: C.dim, fontSize: 12 }}>{sub}</Text> : null}</View>
    {right ? <Text style={{ color: rightColor ?? C.text, fontWeight: '600' }}>{right}</Text> : null}
  </View>
);
export const Empty = ({ text }: { text: string }) => <Text style={{ color: C.dim, textAlign: 'center', paddingVertical: 16 }}>{text}</Text>;
export const Loading = () => <ActivityIndicator color={C.accent} style={{ marginVertical: 16 }} />;
export const ErrorText = ({ text }: { text: string | null }) => (text ? <Text style={{ color: C.bad, marginBottom: 8 }}>{text}</Text> : null);

export function Btn({ label, onPress, kind = 'primary', small }: { label: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; small?: boolean }) {
  const bg = kind === 'primary' ? C.accent : kind === 'danger' ? C.bad : 'transparent';
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ backgroundColor: bg, opacity: pressed ? 0.7 : 1, paddingVertical: small ? 6 : 11, paddingHorizontal: small ? 12 : 16, borderRadius: 10, borderWidth: kind === 'ghost' ? 1 : 0, borderColor: C.line, alignItems: 'center', marginVertical: 4 })}>
      <Text style={{ color: kind === 'ghost' ? C.text : '#111', fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}
export function Field({ label, ...p }: { label: string } & TextInputProps) {
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={{ color: C.dim, fontSize: 12, marginBottom: 4 }}>{label}</Text>
      <TextInput placeholderTextColor={C.dim} {...p} style={{ backgroundColor: C.card2, color: C.text, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 9, borderWidth: 1, borderColor: C.line }} />
    </View>
  );
}
export function Chips<T extends string | number>({ label, options, value, onChange }: { label?: string; options: { value: T; label: string }[]; value: T | null | undefined; onChange: (v: T) => void }) {
  return (
    <View style={{ marginBottom: 10 }}>
      {label ? <Text style={{ color: C.dim, fontSize: 12, marginBottom: 4 }}>{label}</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {options.length === 0 ? <Text style={{ color: C.dim }}>None yet</Text> : null}
        {options.map(o => (
          <Pressable key={String(o.value)} onPress={() => onChange(o.value)} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, backgroundColor: value === o.value ? C.accent : C.card2, borderWidth: 1, borderColor: C.line }}>
            <Text style={{ color: value === o.value ? '#111' : C.text }}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
export const confirmAction = (title: string, msg: string, onYes: () => void) =>
  Alert.alert(title, msg, [{ text: 'Cancel', style: 'cancel' }, { text: 'Confirm', style: 'destructive', onPress: onYes }]);

/** Runs a service call with error alert + data refresh. */
export function useAction() {
  const bump = useData(s => s.bump);
  return async (fn: () => Promise<any>, ok?: string) => {
    try { await fn(); bump(); if (ok) Alert.alert('Done', ok); return true; }
    catch (e: any) { Alert.alert('Error', String(e?.message ?? e)); return false; }
  };
}
