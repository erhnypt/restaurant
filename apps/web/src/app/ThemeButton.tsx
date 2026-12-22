import { Moon, Sun } from 'lucide-react';
import { setTheme, useIsDark } from '../lib/theme';
import { IconButton } from '../ui';

export function ThemeButton() {
  const dark = useIsDark();
  return (
    <IconButton label={dark ? 'Açık temaya geç' : 'Koyu temaya geç'} onClick={() => setTheme(dark ? 'light' : 'dark')}>
      {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </IconButton>
  );
}
