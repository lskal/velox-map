import MoonIcon from '@/assets/icons/MoonIcon/MoonIcon';
import SunIcon from '@/assets/icons/SunIcon/SunIcon';
import { useTheme } from '@/hooks/useTheme';
import { setTheme } from '@/lib/theme';
import type { ThemeButtonProps } from '@/types/props';

// The theme toggle (VXM-013 R17, D11; DESIGN.md → Theme toggle). As on the canvas: the
// icon shows the theme you're in (moon in dark, sun in light), the label says what a
// click does. Its own component, so only the button re-renders on a switch, and the
// mobile menu can reuse it (VXM-016). setTheme() saves the choice; the map follows
// through useTheme() in MapView (VXM-006).
export default function ThemeButton({ className }: ThemeButtonProps) {
	const dark = useTheme() === 'dark';

	return (
		<button
			type="button"
			className={className}
			aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
			onClick={() => setTheme(dark ? 'light' : 'dark')}
		>
			{dark ? <MoonIcon /> : <SunIcon />}
		</button>
	);
}
