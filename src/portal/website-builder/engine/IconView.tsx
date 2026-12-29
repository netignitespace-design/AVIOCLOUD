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
import type { AvioIconName } from './iconLibrary';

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
