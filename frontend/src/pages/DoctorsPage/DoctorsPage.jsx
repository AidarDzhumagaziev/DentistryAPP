import FilterButtons from '../../components/FilterButtons/FilterButtons';
import { getJson } from '../../api/client';
import styles from './DoctorPage.module.css';
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { plural } from '../../utils/plural';
import { initials } from '../../utils/initials';
import { getErrorMessage } from '../../utils/errors';


function DoctorsPage() {
    const [selectedId, setSelectedId] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [specializationsError, setSpecializationsError] = useState(null);
    const [specializations, setSpecializations] = useState([]);
    const { role } = useAuth();
    const canBook = role !== 'doctor' && role !== 'admin';

    const [doctors, setDoctors] = useState([]);
    useEffect(() => {
        let ignore = false;
        const url = selectedId === null
            ? '/api/v1/doctors/'
            : `/api/v1/doctors/?specialization_id=${selectedId}`;

        setIsLoading(true);
        setError(null);

        getJson(url)
            .then((data) => {
                if (!ignore) setDoctors(data);
            })
            .catch((err) => {
                if (!ignore) setError(getErrorMessage(err, 'Не удалось загрузить врачей'));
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
    return (
        <div className={styles.page}>
            <h1>Наши врачи</h1>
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
                {isLoading && <p role="status">Загружаем врачей…</p>}
                {error && <p className="errorMessage" role="alert">{error}</p>}
                {!isLoading && !error && doctors.length === 0 && (
                    <p>По выбранной специальности врачей нет.</p>
                )}
                {!isLoading && !error && doctors.map((doctor) => (
                    <div key={doctor.user_id} className={styles.card}>
                        {doctor.photo_url ? <img src={doctor.photo_url} alt={doctor.user.full_name} className={styles.photo} /> : <div className={styles.photo}>{initials(doctor.user.full_name)}</div>}
                        <p className={styles.name} >{doctor.user.full_name}</p>
                        <p className={styles.specialization} >{doctor.specializations.map((s) => s.specialization.name).join(', ')}</p>
                        <p className={styles.experience} >Стаж {doctor.experience_years} {plural(doctor.experience_years, 'год', 'года', 'лет')}</p>
                        <p className={styles.bio} >{doctor.bio}</p>
                        {canBook && <Link to="/booking" className={styles.bookButton}>Записаться к врачу</Link>}
                    </div>
                ))}
            </div>
        </div>
    )
}

export default DoctorsPage;