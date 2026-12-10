import { Link } from 'react-router-dom';
import { CLINIC } from '../../data/clinic';
import { useAuth } from '../../context/AuthContext';
import styles from './AboutPage.module.css';

function AboutPage() {
  const { role } = useAuth();
  const canBook = role !== 'doctor' && role !== 'admin';

  return (
    <div className={styles.page}>
      <h1>О нас</h1>

    <section className={styles.about}>
    <div className={styles.aboutText}>
        <h2>Стоматологическая клиника ДентаТайм</h2>

        <p>
        ДентаТайм — стоматологическая клиника в Ростове-на-Дону.
        Мы оказываем услуги в области терапевтической,
        хирургической стоматологии и профессиональной гигиены.
        </p>

        <p>
        На нашем сайте вы можете ознакомиться с услугами,
        выбрать врача и записаться на удобное время.
        </p>

        {canBook && (
        <Link to="/booking" className={styles.button}>
            Записаться на приём
        </Link>
        )}
    </div>

    <img
        src="/images/clinic.png"
        alt="Стоматологический кабинет ДентаТайм"
        className={styles.aboutImage}
    />
    </section>

      <h2>Наши преимущества</h2>

      <div className={styles.cards}>
        <div className={styles.card}>
          <h3>Выбор специалиста</h3>
          <p>Ознакомьтесь с опытом и специализацией каждого врача.</p>
        </div>

        <div className={styles.card}>
          <h3>Онлайн-запись</h3>
          <p>Выбирайте удобную дату и время приёма прямо на сайте.</p>
        </div>

        <div className={styles.card}>
          <h3>Личный кабинет</h3>
          <p>Просматривайте предстоящие приёмы и историю посещений.</p>
        </div>
      </div>

      <h2>Контактная информация</h2>

      <section className={styles.contacts}>
        <p><strong>Адрес:</strong> {CLINIC.address}</p>

        <p>
          <strong>Телефон: </strong>
          <a href={CLINIC.phoneLink}>{CLINIC.phone}</a>
        </p>
        <p>
        <strong>Электронная почта: </strong>
        <a href={`mailto:${CLINIC.email}`}>{CLINIC.email}</a>
        </p>
        <p><strong>Режим работы:</strong> {CLINIC.hours}</p>
      </section>
    </div>
  );
}

export default AboutPage;