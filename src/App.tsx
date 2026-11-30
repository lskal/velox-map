import Footer from '@/components/Footer/Footer';
import Header from '@/components/Header/Header';
import MapPage from '@/components/MapPage/MapPage';
import type { CountryCode } from '@/types/map';
import styles from './App.module.scss';

// Until the router (VXM-018) and the landing page (VXM-021), / is the France map.
const COUNTRY: CountryCode = 'FR';

// The layout only (VXM-013 R11): header, the page, footer. The page owns its state;
// what the header and footer need from it is in the map store.
export default function App() {
	return (
		<div className={styles.layout}>
			<Header country={COUNTRY} />
			<MapPage country={COUNTRY} />
			<Footer />
		</div>
	);
}
