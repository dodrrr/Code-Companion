import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { type Chain, type DayStatus, getTodayStr, toLocalDateString, useChains } from '@/context/ChainsContext';
import { validCompletionTime } from '@/domain/chains';
import { useColors } from '@/hooks/useColors';
import { readableTextColor } from '@/constants/sectionTheme';
import { playFeedback } from '@/lib/feedback';

export function yesterdayKey(today: string) {
  const d = new Date(today + 'T12:00:00');
  d.setDate(d.getDate() - 1);
  return toLocalDateString(d);
}

export default function CheckInSheet({ chain, date, close, switchDate }: {
  chain: Chain; date: string; close: () => void; switchDate: (day: string) => void;
}) {
  const c = useColors();
  const { setDayStatus } = useChains();
  const today = getTodayStr();
  const yesterday = yesterdayKey(today);
  const entry = chain.checkIns?.[date];
  const [status, choose] = useState<DayStatus>(chain.minimumDates.includes(date) ? 'minimum' : 'done');
  const [time, setTime] = useState(entry?.completedAt ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const timed = status === 'minimum' || status === 'done';
  const fallback = entry && !entry.retrospective && entry.status === status
    ? new Date(Date.parse(entry.recordedAt) - entry.timezoneOffsetMinutes * 60000).toISOString().slice(11, 16)
    : date === today ? 'Now' : 'No time';
  const options: [DayStatus, string][] = [['done', 'Done'], ['minimum', 'Minimum']];
  if (chain.cadence === 'daily') options.push(['frozen', 'Freeze']);
  if (entry || chain.frozenDates.includes(date) || chain.completedDates.includes(date) || chain.minimumDates.includes(date))
    options.push(['missed', 'Clear']);
  async function save() {
    if (lock.current) return;
    if (timed && time && !validCompletionTime(time)) return setError('Use 24-hour time, e.g. 09:30.');
    lock.current = true;
    setBusy(true);
    try {
      const result = await setDayStatus(chain.id, date, status, timed ? time : '');
      if (result.status === 'persisted') {
        playFeedback('light');
        close();
      } else setError(result.status === 'failed' ? 'Couldn’t save. Try again.' :
        status === 'frozen' ? 'No freezes available.' : 'Check the date and time. Future times aren’t allowed.');
    } catch {
      setError('Couldn’t save. Try again.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return <Modal transparent animationType="fade" onRequestClose={() => { if (!busy) close(); }}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={{ flex: 1, backgroundColor: '#0009', justifyContent: 'flex-end' }}>
      <Pressable disabled={busy} onPress={close} accessible={false} style={{ flex: 1 }} />
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, maxHeight: '90%', backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28 }}
        contentContainerStyle={{ padding: 22, paddingBottom: 42, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ flex: 1, color: c.foreground, fontWeight: '700', fontSize: 22 }}>{chain.name}</Text>
          <Pressable accessibilityRole="button" disabled={busy} onPress={close} hitSlop={10}><Text style={{ color: c.mutedForeground }}>Cancel</Text></Pressable>
        </View>
        <Text style={{ color: c.foreground }}>{date === today ? 'Today · ' : date === yesterday ? 'Yesterday · ' : ''}
          {new Date(date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {options.map(([value, label]) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: status === value }}
            disabled={busy} onPress={() => { choose(value); setError(''); }}
            style={{ backgroundColor: status === value ? chain.color : c.secondary, borderRadius: 24, padding: 14 }}>
            <Text style={{ color: status === value ? readableTextColor(chain.color) : c.foreground }}>{label}</Text>
          </Pressable>)}
        </View>
        {timed && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.foreground }}>Completion time</Text>
            <Text style={{ color: c.mutedForeground, marginTop: 4 }}>Optional · 24h · HH:mm</Text>
          </View>
          <TextInput accessibilityLabel="Completion time, 24 hours, four digits" keyboardType="number-pad" editable={!busy}
            placeholder={fallback} placeholderTextColor={c.mutedForeground} value={time}
            onChangeText={value => {
              const digits = value.replace(/\D/g, '').slice(0, 4);
              setTime(digits.length > 2 ? digits.slice(0, 2) + ':' + digits.slice(2) : digits);
              setError('');
            }}
            style={{ color: c.foreground, backgroundColor: c.secondary, borderRadius: 14, padding: 12, fontSize: 19, textAlign: 'center', minWidth: 100 }} />
        </View>}
        {chain.frozenDates.includes(date) && status !== 'frozen' && <Text style={{ color: c.mutedForeground }}>Replacing this freeze returns its credit, up to two.</Text>}
        {!!error && <Text accessibilityRole="alert" style={{ color: c.foreground }}>{error}</Text>}
        <Pressable disabled={busy} accessibilityRole="button" onPress={save} style={{ backgroundColor: chain.color, padding: 16, borderRadius: 28 }}>
          <Text style={{ textAlign: 'center', color: readableTextColor(chain.color), fontWeight: '600' }}>{busy ? 'Saving…' : 'Save'}</Text>
        </Pressable>
        {date === today && yesterday >= chain.createdAt && <Pressable disabled={busy} accessibilityRole="button" hitSlop={10} onPress={() => switchDate(yesterday)}>
          <Text style={{ color: c.mutedForeground, textAlign: 'center' }}>Edit yesterday</Text>
        </Pressable>}
      </ScrollView>
    </KeyboardAvoidingView>
  </Modal>;
}
