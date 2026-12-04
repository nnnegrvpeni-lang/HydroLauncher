import { cn } from '../utils/cn';
import {
  backgroundStyle,
  instanceIconAsset,
  resolveInstanceIcon,
} from '../utils/instanceIcons';

interface InstanceIconProps {
  icon?: string | null;
  background?: string | null;
  seed?: string;
  alt?: string;
  className?: string;
  imageClassName?: string;
}

export function InstanceIcon({
  icon,
  background,
  seed,
  alt = '',
  className,
  imageClassName,
}: InstanceIconProps) {
  const config = resolveInstanceIcon({ icon, background }, seed ?? '');
  return (
    <div
      className={cn('relative overflow-hidden', className)}
      style={backgroundStyle(config.background)}
    >
      <img
        src={instanceIconAsset(config.icon)}
        alt={alt}
        draggable={false}
        className={cn(
          'h-full w-full object-contain select-none',
          imageClassName,
        )}
      />
    </div>
  );
}
