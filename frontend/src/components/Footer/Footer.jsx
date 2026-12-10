import styles from './Footer.module.css';
import { CLINIC } from '../../data/clinic';
import { Link } from 'react-router-dom';

function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.contacts}>
        <span>ДентаТайм · {CLINIC.address}</span>
        <span>
          <a href={CLINIC.phoneLink} className={styles.phone}>{CLINIC.phone}</a> · {CLINIC.hours}
        </span>
      </div>
      <div className={styles.info}>
        <Link to="/about" className={styles.about}>О нас</Link>
        <span>© 2026 ДентаТайм</span>
      </div>
    </footer>
  );
}

export default Footer;