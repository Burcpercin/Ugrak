// Uygulamanın tek ikon seti: Lucide (ince çizgili, ISC lisanslı).
// Emojiler cihazdan cihaza farklı görünür; bu ikonlar her yerde aynıdır ve renkleri temadan gelir.
// Her ikon ayrı dosyadan alınır; böylece pakette sadece kullandığımız ikonlar yer alır.
import React from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Text } from '@/components/native';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import ArrowRight from 'lucide-react-native/icons/arrow-right';
import Beer from 'lucide-react-native/icons/beer';
import BadgeCheck from 'lucide-react-native/icons/badge-check';
import BookOpen from 'lucide-react-native/icons/book-open';
import CakeSlice from 'lucide-react-native/icons/cake-slice';
import Camera from 'lucide-react-native/icons/camera';
import Check from 'lucide-react-native/icons/check';
import Power from 'lucide-react-native/icons/power';
import Mail from 'lucide-react-native/icons/mail';
import Globe from 'lucide-react-native/icons/globe';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronUp from 'lucide-react-native/icons/chevron-up';
import Clock from 'lucide-react-native/icons/clock';
import Coffee from 'lucide-react-native/icons/coffee';
import Compass from 'lucide-react-native/icons/compass';
import Dices from 'lucide-react-native/icons/dices';
import Footprints from 'lucide-react-native/icons/footprints';
import Flag from 'lucide-react-native/icons/flag';
import Headphones from 'lucide-react-native/icons/headphones';
import Heart from 'lucide-react-native/icons/heart';
import LocateFixed from 'lucide-react-native/icons/locate-fixed';
import Lock from 'lucide-react-native/icons/lock';
import MapPin from 'lucide-react-native/icons/map-pin';
import MessageSquare from 'lucide-react-native/icons/message-square';
import Moon from 'lucide-react-native/icons/moon';
import Plug from 'lucide-react-native/icons/plug';
import QrCode from 'lucide-react-native/icons/qr-code';
import Reply from 'lucide-react-native/icons/reply';
import Salad from 'lucide-react-native/icons/salad';
import Sandwich from 'lucide-react-native/icons/sandwich';
import Soup from 'lucide-react-native/icons/soup';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import Star from 'lucide-react-native/icons/star';
import Store from 'lucide-react-native/icons/store';
import Sunset from 'lucide-react-native/icons/sunset';
import ThumbsDown from 'lucide-react-native/icons/thumbs-down';
import ThumbsUp from 'lucide-react-native/icons/thumbs-up';
import Ticket from 'lucide-react-native/icons/ticket';
import Trees from 'lucide-react-native/icons/trees';
import User from 'lucide-react-native/icons/user';
import Users from 'lucide-react-native/icons/users';
import VolumeX from 'lucide-react-native/icons/volume-x';
import Wifi from 'lucide-react-native/icons/wifi';
import X from 'lucide-react-native/icons/x';
import Zap from 'lucide-react-native/icons/zap';
import Award from 'lucide-react-native/icons/award';
import Bell from 'lucide-react-native/icons/bell';
import ChartColumn from 'lucide-react-native/icons/chart-column';
import Flame from 'lucide-react-native/icons/flame';
import Medal from 'lucide-react-native/icons/medal';
import Sparkles from 'lucide-react-native/icons/sparkles';
import Sun from 'lucide-react-native/icons/sun';
import Trophy from 'lucide-react-native/icons/trophy';
import Type from 'lucide-react-native/icons/type';
import WifiOff from 'lucide-react-native/icons/wifi-off';
import Ban from 'lucide-react-native/icons/ban';
import Eye from 'lucide-react-native/icons/eye';
import EyeOff from 'lucide-react-native/icons/eye-off';
import GraduationCap from 'lucide-react-native/icons/graduation-cap';
import Info from 'lucide-react-native/icons/info';
import Navigation from 'lucide-react-native/icons/navigation';
import Route from 'lucide-react-native/icons/route';
import Search from 'lucide-react-native/icons/search';
import ShieldAlert from 'lucide-react-native/icons/shield-alert';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import UserX from 'lucide-react-native/icons/user-x';
import UserPlus from 'lucide-react-native/icons/user-plus';
import LogOut from 'lucide-react-native/icons/log-out';
import Pencil from 'lucide-react-native/icons/pencil';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import Maximize2 from 'lucide-react-native/icons/maximize-2';
import Smile from 'lucide-react-native/icons/smile';
import Scissors from 'lucide-react-native/icons/scissors';
import Shirt from 'lucide-react-native/icons/shirt';
import Glasses from 'lucide-react-native/icons/glasses';
import ImageIcon from 'lucide-react-native/icons/image';
import Undo2 from 'lucide-react-native/icons/undo-2';
import Trash2 from 'lucide-react-native/icons/trash-2';
import TrendingUp from 'lucide-react-native/icons/trending-up';
import TrendingDown from 'lucide-react-native/icons/trending-down';
import School from 'lucide-react-native/icons/school';
import Palette from 'lucide-react-native/icons/palette';
import Volume2 from 'lucide-react-native/icons/volume-2';
import Banknote from 'lucide-react-native/icons/banknote';
import UsersRound from 'lucide-react-native/icons/users-round';
import Hourglass from 'lucide-react-native/icons/hourglass';
import Unplug from 'lucide-react-native/icons/unplug';
import UtensilsCrossed from 'lucide-react-native/icons/utensils-crossed';
import CirclePlus from 'lucide-react-native/icons/circle-plus';
import CircleMinus from 'lucide-react-native/icons/circle-minus';
import { colors, fonts } from '@/theme';

const ICONS = {
  'arrow-left': ArrowLeft,
  'arrow-right': ArrowRight,
  'badge-check': BadgeCheck,
  beer: Beer,
  'book-open': BookOpen,
  'cake-slice': CakeSlice,
  camera: Camera,
  check: Check,
  power: Power,
  mail: Mail,
  globe: Globe,
  'chevron-down': ChevronDown,
  'chevron-up': ChevronUp,
  clock: Clock,
  coffee: Coffee,
  compass: Compass,
  dices: Dices,
  flag: Flag,
  footprints: Footprints,
  headphones: Headphones,
  heart: Heart,
  'locate-fixed': LocateFixed,
  lock: Lock,
  'map-pin': MapPin,
  'message-square': MessageSquare,
  moon: Moon,
  plug: Plug,
  'qr-code': QrCode,
  reply: Reply,
  salad: Salad,
  sandwich: Sandwich,
  soup: Soup,
  'shield-check': ShieldCheck,
  star: Star,
  store: Store,
  sunset: Sunset,
  'thumbs-down': ThumbsDown,
  'volume-2': Volume2,
  'banknote': Banknote,
  'users-round': UsersRound,
  'hourglass': Hourglass,
  'unplug': Unplug,
  'utensils-crossed': UtensilsCrossed,
  'circle-plus': CirclePlus,
  'circle-minus': CircleMinus,
  'thumbs-up': ThumbsUp,
  ticket: Ticket,
  trees: Trees,
  user: User,
  users: Users,
  'volume-x': VolumeX,
  wifi: Wifi,
  x: X,
  zap: Zap,
  'award': Award,
  'bell': Bell,
  'chart-column': ChartColumn,
  'flame': Flame,
  'medal': Medal,
  'sparkles': Sparkles,
  'sun': Sun,
  'trophy': Trophy,
  'type': Type,
  'wifi-off': WifiOff,
  'ban': Ban,
  'eye': Eye,
  'eye-off': EyeOff,
  'graduation-cap': GraduationCap,
  'info': Info,
  'navigation': Navigation,
  'route': Route,
  'search': Search,
  'shield-alert': ShieldAlert,
  'triangle-alert': TriangleAlert,
  'user-x': UserX,
  'user-plus': UserPlus,
  'log-out': LogOut,
  pencil: Pencil,
  'chevron-right': ChevronRight,
  'chevron-left': ChevronLeft,
  'maximize-2': Maximize2,
  smile: Smile,
  scissors: Scissors,
  shirt: Shirt,
  glasses: Glasses,
  image: ImageIcon,
  'undo-2': Undo2,
  'trash-2': Trash2,
  'trending-up': TrendingUp,
  'trending-down': TrendingDown,
  school: School,
  palette: Palette,
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 16,
  color = colors.ink,
  fill,
  strokeWidth = 2,
}: {
  name: IconName;
  size?: number;
  color?: string;
  /** İçi dolu çizim için (ör. favorideki kalp). */
  fill?: string;
  strokeWidth?: number;
}) {
  const C = ICONS[name];
  return <C size={size} color={color} fill={fill ?? 'none'} strokeWidth={strokeWidth} />;
}

/** İkon + yazı, aynı hizada. Kart satırları, etiketler, kısa bilgi notları için. */
export function IconText({
  icon,
  children,
  color = colors.muted,
  iconColor,
  size = 14,
  style,
  textStyle,
  numberOfLines,
}: {
  icon: IconName;
  children: React.ReactNode;
  color?: string;
  iconColor?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const t = StyleSheet.flatten(textStyle) ?? {};
  const lineH = t.lineHeight ?? 17; // yazının varsayılan satır yüksekliğiyle aynı
  return (
    // İkon ilk satırla hizalı kalır (yazı birkaç satıra kırılsa da üstte durur).
    <View style={[{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }, style]}>
      <View style={{ height: lineH, justifyContent: 'center' }}>
        <Icon name={icon} size={size} color={iconColor ?? color} />
      </View>
      <Text
        numberOfLines={numberOfLines}
        style={[{ fontSize: 12.5, lineHeight: 17, color, flexShrink: 1 }, textStyle]}
      >
        {children}
      </Text>
    </View>
  );
}

/** Başlık + solunda ikon (kutu başlıkları için; H3 ile aynı yazı). */
export function IconTitle({
  icon,
  children,
  style,
  size = 20,
}: {
  icon: IconName;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  size?: number;
}) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, style]}>
      <Icon name={icon} size={size} color={colors.ink} strokeWidth={2.25} />
      <Text style={{ fontFamily: fonts.pixel, fontSize: size, lineHeight: size + 4, color: colors.ink, flexShrink: 1 }}>
        {children}
      </Text>
    </View>
  );
}
