import { statusNames } from '../../data/mockAppointments';
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { authFetch } from '../../api/client';
import styles from './AccountPage.module.css';
import { useSaveNotice } from '../../context/useSaveNotice';
import HealthForm from '../../components/HealthForm/HealthForm';
import { CLINIC } from '../../data/clinic';
import { formatPhone } from '../../utils/phone';
import { getErrorMessage, handleResponse } from '../../utils/errors';
import MedicalRecord from '../../components/MedicalRecord/MedicalRecord';
import AppointmentComment from '../../components/AppointmentComment/AppointmentComment';

function getDay(start) {
    return new Date(start).getDate();
}

function getMonth(start) {
    return new Date(start).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }).split(' ')[1];
}
function getTime(start) {
    return new Date(start).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}
const DAY_MS = 24 * 60 * 60 * 1000;

function isUpcoming(appointment) {
    const activeStatus = appointment.status === 'scheduled' || appointment.status === 'confirmed';
    return activeStatus && new Date(appointment.starts_at) > Date.now();
}
function canCancel(appointment) {
    const activeStatus = appointment.status === 'scheduled' || appointment.status === 'confirmed';
    const moreThanDay = new Date(appointment.starts_at) - Date.now() > DAY_MS;
    return activeStatus && moreThanDay;
}

const tabs = [
    { id: 'appointments', label: 'Мои записи' },
    { id: 'profile', label: 'Профиль' },
    { id: 'health', label: 'Анкета здоровья' },
];

function AccountPage() {
    const showSaveNotice = useSaveNotice();
    const [tab, setTab] = useState('appointments');
    const [appointments, setAppointments] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [profile, setProfile] = useState(null);
    const [isProfileLoading, setIsProfileLoading] = useState(true);
    const [profileSaveError, setProfileSaveError] = useState(null);
    const [user, setUser] = useState(null);
    const [userError, setUserError] = useState(null);
    const [profileLoadError, setProfileLoadError] = useState(null);
    const [cancelError, setCancelError] = useState(null);

    useEffect(() => {
        authFetch('/api/v1/appointments/me/')
            .then(handleResponse)
            .then(setAppointments)
            .catch((err) => setError(
                `Загрузка записей. ${getErrorMessage(err, 'Не удалось загрузить записи')}`
            ))
            .finally(() => setIsLoading(false));
    }, []);

    useEffect(() => {
        authFetch('/api/v1/patients/me/')
            .then((response) => response.status === 404 ? null : handleResponse(response))
            .then(setProfile)
            .catch((err) => setProfileLoadError(
                `Загрузка анкеты. ${getErrorMessage(err, 'Не удалось загрузить анкету')}`
            ))
            .finally(() => setIsProfileLoading(false));
    }, []);

    useEffect(() => {
        authFetch('/api/v1/users/me/')
            .then(handleResponse)
            .then(setUser)
            .catch((err) => setUserError(
                `Загрузка профиля. ${getErrorMessage(err, 'Не удалось загрузить профиль')}`
            ));
    }, []);

    function saveProfile(values) {
        setProfileSaveError(null);

        authFetch('/api/v1/patients/me/', {
            method: profile ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(values),
        })
            .then(handleResponse)
            .then((data) => {
                setProfile(data);
                showSaveNotice('Анкета сохранена.');
            })
            .catch((err) => setProfileSaveError(
                `Сохранение анкеты. ${getErrorMessage(err, 'Не удалось сохранить анкету')}`
            ));
    }

    function cancel(id) {
        if (!confirm('Отменить запись?')) return;

        setCancelError(null);

        authFetch(`/api/v1/appointments/${id}/cancel-by-patient`, { method: 'PATCH' })
            .then(handleResponse)
            .then((updated) => {
                setAppointments((current) =>
                    current.map((a) => a.id === id ? updated : a)
                );
            })
            .catch((err) => setCancelError(
                `Отмена записи. ${getErrorMessage(err, 'Не удалось отменить запись')}`
            ));
    }

    function renderAppointment(appointment) {
        return (
            <div key={appointment.id} className={styles.row}>
                <div className={styles.dateBox}>
                    <span className={styles.day}>{getDay(appointment.starts_at)}</span>
                    <span className={styles.month}>{getMonth(appointment.starts_at)}</span>
                    <span className={styles.time}>{getTime(appointment.starts_at)}</span>
                </div>

                <div className={styles.info}>
                    <span className={styles.service}>{appointment.service.name}</span>
                    <span className={styles.doctor}>{appointment.doctor.user.full_name} · кабинет {appointment.cabinet.number}</span>
                    <span className={`${styles.status} ${styles[appointment.status]}`}>
                        {statusNames[appointment.status]}
                    </span>
                    {appointment.status === 'completed' && <MedicalRecord appointmentId={appointment.id} />}
                    {appointment.status === 'completed' && (
                        <AppointmentComment appointmentId={appointment.id} editable />
                    )}
                </div>
                {canCancel(appointment) && (
                    <button onClick={() => cancel(appointment.id)} className="danger">Отменить</button>
                )}
                {(appointment.status === 'scheduled' || appointment.status === 'confirmed') && !canCancel(appointment) && (
                    <span className={styles.cancelHint}>
                        Отменить можно по телефону <a href={CLINIC.phoneLink} className={styles.hintPhone}>{CLINIC.phone}</a>
                    </span>
                )}
                {!isUpcoming(appointment) && (
                    <Link
                        to="/booking"
                        state={{ serviceId: appointment.service.id, doctorId: appointment.doctor.user_id }}
                        className={styles.againLink}
                    >
                        Записаться снова
                    </Link>
                )}
            </div>
        );
    }

    if (isLoading) {
        return <p>Загрузка…</p>;
    }
    const upcoming = appointments.filter((a) => isUpcoming(a));
    upcoming.sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
    const others = appointments.filter((a) => !isUpcoming(a));
    others.sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at));

    return (
        <div>
            <div className={styles.top}>
                <h1>Личный кабинет</h1>
                {tab === 'appointments' && (error || cancelError) && (
                    <p className="errorMessage" role="alert">{error || cancelError}</p>
                )}

                {tab === 'profile' && userError && (
                    <p className="errorMessage" role="alert">{userError}</p>
                )}

                {(tab === 'profile' || tab === 'health') && profileLoadError && (
                    <p className="errorMessage" role="alert">{profileLoadError}</p>
                )}
                <Link to="/booking" className={styles.newButton}>Новая запись</Link>
            </div>
            <div className={styles.tabs}>
                {tabs.map((t) => (
                    <button
                        key={t.id}
                        className={t.id === tab ? `${styles.tab} ${styles.tabActive}` : styles.tab}
                        onClick={() => setTab(t.id)}
                    >
                        {t.label}
                    </button>
                ))}
            </div>
            {tab === 'appointments' && (
                <div>
                    {appointments.length === 0 && <p>У вас пока нет записей.</p>}

                    {upcoming.length > 0 && (
                        <section className={styles.section}>
                            <h2 className={styles.sectionTitle}>Предстоящие</h2>
                            <div className={styles.list}>
                                {upcoming.map((appointment) => renderAppointment(appointment))}
                            </div>
                        </section>
                    )}

                    {others.length > 0 && (
                        <section className={styles.section}>
                            <h2 className={styles.sectionTitle}>Прошедшие и отменённые</h2>
                            <div className={styles.list}>
                                {others.map((appointment) => renderAppointment(appointment))}
                            </div>
                        </section>
                    )}
                </div>
            )}
            {tab === 'profile' && (
                <div className={styles.profileCard}>
                    {isProfileLoading && <p>Загрузка…</p>}
                    {!isProfileLoading && (
                        <dl className={styles.profileList}>
                            {user && (
                                <>
                                    <dt>Имя</dt>
                                    <dd>{user.full_name}</dd>
                                    <dt>Телефон</dt>
                                    <dd>{formatPhone(user.phone.slice(2))}</dd>
                                    <dt>Почта</dt>
                                    <dd>{user.email}</dd>
                                </>
                            )}
                            {profile && (
                                <>
                                    <dt>Дата рождения</dt>
                                    <dd>{profile.birth_date.split('-').reverse().join('.')}</dd>
                                    <dt>Аллергии</dt>
                                    <dd>{profile.allergies || '—'}</dd>
                                    <dt>Хронические заболевания</dt>
                                    <dd>{profile.chronic_diseas || '—'}</dd>
                                </>
                            )}
                        </dl>
                    )}
                    {!isProfileLoading && !profileLoadError && !profile && (
                        <>
                            <p className={styles.profileNote}>Анкета здоровья ещё не заполнена.</p>
                            <button onClick={() => setTab('health')}>Заполнить анкету</button>
                        </>
                    )}
                </div>
            )}
            {tab === 'health' && (
                <div>
                    {isProfileLoading && <p>Загрузка…</p>}
                    {!isProfileLoading && !profileLoadError && !profile && (
                        <p className={styles.profileNote}>Анкету видит врач перед приёмом. Её нужно заполнить один раз, перед первой записью.</p>
                    )}
                    {!isProfileLoading && !profileLoadError && (
                        <HealthForm
                            initial={profile}
                            submitLabel="Сохранить"
                            onSave={saveProfile}
                            saveError={profileSaveError}
                        />
                    )}
                </div>
            )}
        </div>
    );
}

export default AccountPage;