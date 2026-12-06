import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Pressable } from '@/components/native';
import { api, errorMessage } from '@/lib/api';
import type { ReviewItem } from '@/lib/types';
import { colors } from '@/theme';
import { IconText } from './Icon';
import { Button, Field, P, Row } from './ui';

/** "Uğrak ekibi" notu: adminin yoruma yazdığı açıklama. Mekanın cevabından ayrı, mavi blok. */
export function TeamNoteBlock({ text }: { text: string }) {
  return (
    <View
      style={{
        marginTop: 12,
        borderLeftWidth: 4,
        borderColor: colors.blue,
        backgroundColor: colors.blueSoft,
        paddingHorizontal: 10,
        paddingVertical: 8,
      }}
    >
      <IconText icon="shield-check" color={colors.ink} iconColor={colors.link} textStyle={{ fontWeight: '700' }}>
        Uğrak ekibi
      </IconText>
      <P raw style={{ fontSize: 14, marginTop: 4 }}>{text}</P>
    </View>
  );
}

/** Admin için: notu gösterir, yazdırır, düzenletir, sildirir. Yetkiyi veritabanı ayrıca denetler. */
export function TeamNoteEditor({ r, onSaved }: { r: ReviewItem; onSaved: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(r.team_note ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setText(r.team_note ?? ''), [r.team_note]);

  async function save(t: string | null) {
    setBusy(true);
    setErr(null);
    try {
      await api.teamNoteReview(r.id, t);
      setOpen(false);
      await onSaved();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <View>
        {r.team_note ? <TeamNoteBlock text={r.team_note} /> : null}
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          style={{ alignSelf: 'flex-start', marginTop: 10 }}
          hitSlop={8}
        >
          <IconText icon="shield-check" color={colors.link} textStyle={{ fontWeight: '700' }}>
            {r.team_note ? 'Uğrak ekibi notunu düzenle' : 'Uğrak ekibi notu yaz'}
          </IconText>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={{ marginTop: 12 }}>
      <Field
        label="Uğrak ekibi notu"
        value={text}
        onChangeText={(t) => setText(t.slice(0, 300))}
        placeholder="Teşekkürler, bildirimini mekanla paylaştık…"
        multiline
        maxLength={300}
        style={{ minHeight: 70, textAlignVertical: 'top' }}
        hint={`${text.length}/300 · herkese görünür, “Uğrak ekibi” olarak`}
        error={err}
      />
      <Row style={{ gap: 10, flexWrap: 'wrap' }}>
        <Button small title="NOTU KAYDET" loading={busy} disabled={text.trim().length < 2} onPress={() => save(text)} />
        {r.team_note ? <Button small variant="danger" title="Notu sil" onPress={() => save(null)} /> : null}
        <Button small variant="secondary" title="Vazgeç" onPress={() => setOpen(false)} />
      </Row>
    </View>
  );
}
