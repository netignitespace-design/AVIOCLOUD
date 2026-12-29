import React from 'react';
import {
  Activity, ArrowRight, Award, Bell, Briefcase, Calendar, Camera, Check,
  CheckCircle, ChevronRight, Clock, Code, Coffee, Compass, Download,
  ExternalLink, Facebook, FileText, Globe, Heart, Instagram, Laptop, Leaf,
  Linkedin, Mail, MapPin, Menu, MessageCircle, Music, Phone, Play, Quote,
  Search, ShieldCheck, ShoppingBag, Sparkles, Star, Users, Video, Youtube,
  Zap, Home, Building2, Settings, User, Send, Wrench,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export const AVIO_ICON_LIBRARY = [
  { name: 'activity', label: 'Activity', category: 'business' },
  { name: 'arrow-right', label: 'Arrow right', category: 'interface' },
  { name: 'award', label: 'Award', category: 'business' },
  { name: 'bell', label: 'Notification', category: 'interface' },
  { name: 'briefcase', label: 'Briefcase', category: 'business' },
  { name: 'calendar', label: 'Calendar', category: 'interface' },
  { name: 'camera', label: 'Camera', category: 'creative' },
  { name: 'check', label: 'Check', category: 'interface' },
  { name: 'check-circle', label: 'Check circle', category: 'interface' },
  { name: 'chevron-right', label: 'Chevron right', category: 'interface' },
  { name: 'clock', label: 'Clock', category: 'interface' },
  { name: 'code', label: 'Code', category: 'creative' },
  { name: 'coffee', label: 'Coffee', category: 'creative' },
  { name: 'compass', label: 'Compass', category: 'business' },
  { name: 'download', label: 'Download', category: 'interface' },
  { name: 'external-link', label: 'External link', category: 'interface' },
  { name: 'facebook', label: 'Facebook', category: 'social' },
  { name: 'file-text', label: 'File text', category: 'business' },
  { name: 'globe', label: 'Globe', category: 'business' },
  { name: 'heart', label: 'Heart', category: 'creative' },
  { name: 'instagram', label: 'Instagram', category: 'social' },
  { name: 'laptop', label: 'Laptop', category: 'creative' },
  { name: 'leaf', label: 'Leaf', category: 'creative' },
  { name: 'linkedin', label: 'LinkedIn', category: 'social' },
  { name: 'mail', label: 'Email', category: 'communication' },
  { name: 'map-pin', label: 'Map pin', category: 'communication' },
  { name: 'menu', label: 'Menu', category: 'interface' },
  { name: 'message-circle', label: 'Message', category: 'communication' },
  { name: 'music', label: 'Music', category: 'creative' },
  { name: 'phone', label: 'Phone', category: 'communication' },
  { name: 'play', label: 'Play', category: 'interface' },
  { name: 'quote', label: 'Quote', category: 'creative' },
  { name: 'search', label: 'Search', category: 'interface' },
  { name: 'shield-check', label: 'Shield check', category: 'business' },
  { name: 'shopping-bag', label: 'Shopping bag', category: 'business' },
  { name: 'sparkles', label: 'Sparkles', category: 'creative' },
  { name: 'star', label: 'Star', category: 'creative' },
  { name: 'users', label: 'Users', category: 'business' },
  { name: 'video', label: 'Video', category: 'creative' },
  { name: 'youtube', label: 'YouTube', category: 'social' },
  { name: 'zap', label: 'Zap', category: 'business' },
  { name: 'home', label: 'Home', category: 'business' },
  { name: 'building-2', label: 'Building', category: 'business' },
  { name: 'settings', label: 'Settings', category: 'interface' },
  { name: 'user', label: 'User', category: 'business' },
  { name: 'send', label: 'Send', category: 'communication' },
  { name: 'wrench', label: 'Wrench', category: 'business' },
] as const;

export type AvioIconName = typeof AVIO_ICON_LIBRARY[number]['name'];
export type AvioIconCategory = typeof AVIO_ICON_LIBRARY[number]['category'];

const ICONS: Record<AvioIconName, LucideIcon> = {
  activity: Activity,
  'arrow-right': ArrowRight,
  award: Award,
  bell: Bell,
  briefcase: Briefcase,
  calendar: Calendar,
  camera: Camera,
  check: Check,
  'check-circle': CheckCircle,
  'chevron-right': ChevronRight,
  clock: Clock,
  code: Code,
  coffee: Coffee,
  compass: Compass,
  download: Download,
  'external-link': ExternalLink,
  facebook: Facebook,
  'file-text': FileText,
  globe: Globe,
  heart: Heart,
  instagram: Instagram,
  laptop: Laptop,
  leaf: Leaf,
  linkedin: Linkedin,
  mail: Mail,
  'map-pin': MapPin,
  menu: Menu,
  'message-circle': MessageCircle,
  music: Music,
  phone: Phone,
  play: Play,
  quote: Quote,
  search: Search,
  'shield-check': ShieldCheck,
  'shopping-bag': ShoppingBag,
  sparkles: Sparkles,
  star: Star,
  users: Users,
  video: Video,
  youtube: Youtube,
  zap: Zap,
  home: Home,
  'building-2': Building2,
  settings: Settings,
  user: User,
  send: Send,
  wrench: Wrench,
};

export function AvioIconView({
  name,
  size = 24,
  strokeWidth = 2,
  color = 'currentColor',
  ariaLabel,
}: {
  name: string;
  size?: number;
  strokeWidth?: number;
  color?: string;
  ariaLabel?: string;
}) {
  const Icon = Object.prototype.hasOwnProperty.call(ICONS, name) ? ICONS[name as AvioIconName] : Sparkles;
  return (
    <Icon
      size={Math.min(128, Math.max(8, size))}
      strokeWidth={Math.min(4, Math.max(1, strokeWidth))}
      color={color}
      aria-hidden={!ariaLabel}
      aria-label={ariaLabel || undefined}
      role={ariaLabel ? 'img' : undefined}
      focusable="false"
    />
  );
}
