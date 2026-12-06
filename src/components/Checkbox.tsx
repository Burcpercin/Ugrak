import React from 'react';
import { View } from 'react-native';
import { Pressable } from '@/components/native';
import { colors } from '@/theme';
import { Icon } from './Icon';
import { P } from './ui';

export function Checkbox({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12, gap: 10 }}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderWidth: 3,
          borderColor: colors.ink,
          backgroundColor: checked ? colors.green : colors.card,
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 1,
        }}
      >
        {checked ? <Icon name="check" size={16} color="#fff" strokeWidth={3} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        {/* Düz metin verilirse uygulamanın yazı tipiyle yaz (yoksa web'de serif çıkıyor) */}
        {typeof children === 'string' ? (
          <P style={{ fontSize: 15 }}>{children}</P>
        ) : (
          children
        )}
      </View>
    </Pressable>
  );
}
