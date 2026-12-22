import { Moon, Sun } from 'lucide-react';
import { cn } from '../lib/cn';
import { setTheme, useIsDark } from '../lib/theme';
import { IconButton } from '../ui';

export function ThemeButton({ className }: { className?: string }) {
  const dark = useIsDark();
  return (
    <IconButton label={dark ? 'Açık temaya geç' : 'Koyu temaya geç'} onClick={() => setTheme(dark ? 'light' : 'dark')} className={cn(className)}>
      {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </IconButton>
  );
}
