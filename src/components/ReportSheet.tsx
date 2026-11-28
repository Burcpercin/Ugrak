import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { errorMessage } from '@/lib/api';
import { REPORT_NOTE_MAX } from '@/lib/reports';
import { Sheet } from './PanelKit';
import { Banner, Button, Chip, Field, Row, Small } from './ui';

/**
 * Şikayet / bildirim penceresi: neden seç, istersen kısa açıklama yaz, gönder.
 * Kurallar (doğrulanmış öğrenci, günlük sınır, tek şikayet) veritabanında
 * ayrıca kontrol edilir; burası sadece formu toplar.
 */
export function ReportSheet<T extends string>({
  visible,
  title,
  intro,
  reasons,
  onSubmit,
  onClose,
}: {
  visible: boolean;
  title: string;
  intro: string;
  reasons: { key: T; label: string }[];
  onSubmit: (reason: T, note: string) => Promise<void>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<T | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Her açılışta temiz form
  useEffect(() => {
    if (visible) {
      setReason(null);
      setNote('');
      setError(null);
    }
  }, [visible]);

  async function send() {
    if (!reason) return setError('Bir neden seç.');
    if (reason === 'diger' && note.trim().length < 5) return setError('“Diğer” seçtiysen kısaca ne olduğunu yaz.');
    setBusy(true);
    setError(null);
    try {
      await onSubmit(reason, note.trim());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <Small style={{ marginBottom: 12 }}>{intro}</Small>
      <Row style={{ flexWrap: 'wrap', marginBottom: 10 }}>
        {reasons.map((r) => (
          <Chip key={r.key} label={r.label} active={reason === r.key} onPress={() => {
              setReason(r.key);
              setError(null);
            }} />
        ))}
      </Row>
      <Field
        label={reason === 'diger' ? 'Açıklama (zorunlu)' : 'Açıklama (isteğe bağlı)'}
        value={note}
        onChangeText={(t) => {
          setNote(t.slice(0, REPORT_NOTE_MAX));
          setError(null);
        }}
        placeholder="Kısaca ne gördüğünü yaz"
        multiline
        maxLength={REPORT_NOTE_MAX}
        style={{ minHeight: 80, textAlignVertical: 'top' }}
        hint={`${note.length}/${REPORT_NOTE_MAX}`}
      />
      {error ? <Banner kind="error" text={error} /> : null}
      <Row style={{ gap: 10, marginTop: 4 }}>
        <View style={{ flex: 1 }}>
          <Button title="GÖNDER" loading={busy} onPress={send} />
        </View>
        <Button variant="secondary" title="Vazgeç" onPress={onClose} />
      </Row>
    </Sheet>
  );
}
