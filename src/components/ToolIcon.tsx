import React from 'react';
import {
  AlignLeft,
  Briefcase,
  Calculator,
  CalendarClock,
  Camera,
  Code2,
  FileText,
  FolderHeart,
  Gamepad2,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Languages,
  LayoutGrid,
  Mail,
  MessageCircle,
  MessageSquare,
  Mic,
  PenTool,
  PlaySquare,
  Radio,
  Shapes,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Store,
  TrendingUp,
  Users,
  Video,
  Youtube,
} from 'lucide-react';

interface ToolIconProps {
  name: string;
  className?: string;
}

export const ToolIcon: React.FC<ToolIconProps> = ({ name, className = 'w-5 h-5' }) => {
  switch (name) {
    case 'MessageSquare':
      return <MessageSquare className={className} />;
    case 'MessageCircle':
      return <MessageCircle className={className} />;
    case 'PenTool':
      return <PenTool className={className} />;
    case 'Image':
      return <ImageIcon className={className} />;
    case 'Video':
      return <Video className={className} />;
    case 'Code2':
      return <Code2 className={className} />;
    case 'Languages':
      return <Languages className={className} />;
    case 'GraduationCap':
      return <GraduationCap className={className} />;
    case 'Briefcase':
      return <Briefcase className={className} />;
    case 'Share2':
      return <Share2 className={className} />;
    case 'Youtube':
      return <Youtube className={className} />;
    case 'Shapes':
      return <Shapes className={className} />;
    case 'FileText':
      return <FileText className={className} />;
    case 'Mail':
      return <Mail className={className} />;
    case 'AlignLeft':
      return <AlignLeft className={className} />;
    case 'Calculator':
      return <Calculator className={className} />;
    case 'Mic':
      return <Mic className={className} />;
    case 'Users':
      return <Users className={className} />;
    case 'Globe':
      return <Globe className={className} />;
    case 'Smartphone':
      return <Smartphone className={className} />;
    case 'Radio':
      return <Radio className={className} />;
    case 'CalendarClock':
      return <CalendarClock className={className} />;
    case 'LayoutGrid':
      return <LayoutGrid className={className} />;
    case 'ShieldAlert':
      return <ShieldAlert className={className} />;
    case 'ShieldCheck':
      return <ShieldCheck className={className} />;
    case 'FolderHeart':
      return <FolderHeart className={className} />;
    case 'Gamepad2':
      return <Gamepad2 className={className} />;
    case 'Camera':
      return <Camera className={className} />;
    case 'TrendingUp':
      return <TrendingUp className={className} />;
    case 'Store':
      return <Store className={className} />;
    case 'PlaySquare':
      return <PlaySquare className={className} />;
    default:
      return <MessageSquare className={className} />;
  }
};
