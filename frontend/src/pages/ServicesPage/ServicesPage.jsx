import FilterButtons from '../../components/FilterButtons/FilterButtons';
import { getJson } from '../../api/client';
import styles from './ServicesPage.module.css';
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../utils/errors';

function ServicesPage() {

  const [selectedId, setSelectedId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const { role } = useAuth();
  const [specializationsError, setSpecializationsError] = useState(null);
  const [specializations, setSpecializations] = useState([]);
  const canBook = role !== 'doctor' && role !== 'admin';
  const [services, setServices] = useState([]);

  useEffect(() => {
    let ignore = false;
    const url = selectedId === null
      ? '/api/v1/services/'
      : `/api/v1/services/?specialization_id=${selectedId}`;

    setIsLoading(true);
    setError(null);

    getJson(url)
      .then((data) => {
        if (!ignore) setServices(data);
      })
      .catch((err) => {
        if (!ignore) setError(getErrorMessage(err, 'Не удалось загрузить услуги'));
      })
      .finally(() => {
        if (!ignore) setIsLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [selectedId]);

  useEffect(() => {
    getJson('/api/v1/specializations/')
      .then((data) => setSpecializations(data))
      .catch((err) => {
        setSpecializationsError(
          getErrorMessage(err, 'Не удалось загрузить специальности')
        );
      });
  }, []);

  const urgentServices = services.filter((s) => s.name === 'Острая боль');
  const otherServices = services.filter((s) => s.name !== 'Острая боль');
  const sortedServices = [...urgentServices, ...otherServices];

  function getSpecName(id) {
    const spec = specializations.find((s) => s.id === id);
    return spec ? spec.name : '';
  }
  return (
    <div className={styles.page}>
      <h1>Услуги и цены</h1>
      {specializationsError ? (
        <p className="errorMessage" role="alert">
          Фильтры недоступны. {specializationsError}
        </p>
      ) : (
        <FilterButtons
          items={specializations}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      )}
      <div className={styles.grid}>
        {isLoading && <p role="status">Загружаем услуги…</p>}
        {error && <p className="errorMessage" role="alert">{error}</p>}
        {!isLoading && !error && sortedServices.length === 0 && (
          <p>По выбранной специальности услуг нет.</p>
        )}
        {!isLoading && !error && sortedServices.map((service) => (
          <div key={service.id} className={service.name === 'Острая боль' ? `${styles.card} ${styles.urgent}` : styles.card}>
            <div className={styles.cardTop}>
              <p className={styles.name} >{service.name}</p>
              <span className={styles.duration}>{service.duration_min} мин</span>
            </div>
            <p className={styles.description}>{service.description}</p>
            <span className={styles.spec}>{getSpecName(service.specialization_id)}</span>
            {service.requires_consultation && <span className={styles.consult}>Сначала нужна консультация</span>}
            <div className={styles.cardBottom}>
              <p className={styles.price} >от {Number(service.price_from).toLocaleString('ru-RU')} ₽</p>
              {canBook && <Link to="/booking" state={{ serviceId: service.id }} className={service.name === 'Острая боль' ? `${styles.bookButton} ${styles.urgentButton}` : styles.bookButton}>Записаться</Link>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default ServicesPage;