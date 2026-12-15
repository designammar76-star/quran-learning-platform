import {
  ArrowLeft,
  Bell,
  BookOpen,
  Calendar,
  ChartLine,
  Check,
  CheckCircle2,
  ChevronLeft,
  CircleHelp,
  ClipboardList,
  Clock3,
  House,
  Info,
  Eye,
  LockKeyhole,
  GraduationCap,
  Sparkles,
  MapPin,
  MessageCircle,
  Mic,
  Search,
  Settings,
  ShieldCheck,
  Star,
  Trophy,
  UserRound,
  Users,
  X,
} from 'lucide-react-native';

const ICONS = {
  arrowLeft: ArrowLeft,
  bell: Bell,
  book: BookOpen,
  calendar: Calendar,
  chart: ChartLine,
  check: Check,
  checkCircle: CheckCircle2,
  chevronLeft: ChevronLeft,
  help: CircleHelp,
  clipboard: ClipboardList,
  clock: Clock3,
  home: House,
  info: Info,
  eye: Eye,
  lock: LockKeyhole,
  graduationCap: GraduationCap,
  sparkles: Sparkles,
  mapPin: MapPin,
  message: MessageCircle,
  mic: Mic,
  search: Search,
  settings: Settings,
  shield: ShieldCheck,
  star: Star,
  trophy: Trophy,
  user: UserRound,
  users: Users,
  x: X,
} as const;

export type AppIconName = keyof typeof ICONS;

type AppIconProps = {
  name: AppIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  fill?: string;
};

export function AppIcon({
  name,
  size = 22,
  color = '#087C68',
  strokeWidth = 2,
  fill,
}: AppIconProps) {
  const IconComponent = ICONS[name];
  return <IconComponent size={size} color={color} strokeWidth={strokeWidth} fill={fill} />;
}
