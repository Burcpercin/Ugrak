import React from 'react';
import { Tabs } from 'expo-router';
import { tr } from '@/i18n';
import { OpenToGuests } from '@/components/RequireStudent';
import { Icon } from '@/components/Icon';
import { isNative } from '@/lib/useLayout';
import { colors, fonts } from '@/theme';

export default function TabsLayout() {
  return (
    <OpenToGuests>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.blue,
          tabBarInactiveTintColor: colors.muted,
          // Web'de gezinme üstteki menüden (TopNav) yapılır, alt çubuk gizli.
          // Telefonda alt sekme çubuğu görünür; alttaki güvenli alanı kendisi ayarlar.
          tabBarStyle: isNative
            ? { backgroundColor: colors.paper, borderTopWidth: 3, borderTopColor: colors.ink, paddingTop: 6 }
            : { display: 'none' },
          tabBarLabelStyle: { fontFamily: fonts.pixel, fontSize: 14 },
          sceneStyle: { backgroundColor: colors.bg },
        }}
      >
        <Tabs.Screen
          name="kesfet"
          options={{ title: tr('Keşfet'), tabBarIcon: ({ color }) => <Icon name="compass" size={22} color={String(color)} /> }}
        />
        <Tabs.Screen
          name="kampanyalar"
          options={{ title: tr('Kampanyalar'), tabBarIcon: ({ color }) => <Icon name="ticket" size={22} color={String(color)} /> }}
        />
        <Tabs.Screen
          name="profil"
          options={{ title: tr('Profil'), tabBarIcon: ({ color }) => <Icon name="user" size={22} color={String(color)} /> }}
        />
      </Tabs>
    </OpenToGuests>
  );
}
