import { statusNames } from '../../data/mockAppointments';
import { useState, useEffect } from 'react';
import { authFetch } from '../../api/client';
import { getErrorMessage, handleResponse } from '../../utils/errors';
import MedicalRecord from '../../components/MedicalRecord/MedicalRecord';

import styles from './DoctorCabinetPage.module.css';
import AppointmentComment from '../../components/AppointmentComment/AppointmentComment';

function formatDate(d) {
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${month}-${day}`;
}
function isFilled(text) {
    const value = text.trim().toLowerCase();
    return value !== '' && value !== 'нет';
}
function loadAppointments() {
    return authFetch('/api/v1/doctors/me/appointments').then(handleResponse);
}
function canMark(appointment) {
    const started = new Date(appointment.starts_at) <= Date.now();
    return appointment.status === 'confirmed' && started;
}

function DoctorCabinetPage() {
    const [appointments, setAppointments] = useState([]);
    const [day, setDay] = useState(formatDate(new Date()));
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [statusError, setStatusError] = useState(null);
    const [section, setSection] = useState('appointments');

    useEffect(() => {
        loadAppointments()
            .then((data) => setAppointments(data))
            .catch((err) => {
                const message = getErrorMessage(err, 'Не удалось загрузить приёмы');
                setError(`Загрузка приёмов. ${message}`);
            })
            .finally(() => setIsLoading(false));
    }, []);

    function shiftDay(offset) {
        const d = new Date(day);
        d.setDate(d.getDate() + offset);
        return setDay(formatDate(d));
    }

    const dayAppointments = appointments.filter((a) => a.starts_at.slice(0, 10) === day);
    dayAppointments.sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));

    function changeStatus(id, action) {
        setStatusError(null);

        authFetch(`/api/v1/appointments/${id}/${action}`, { method: 'PATCH' })
            .then(handleResponse)
            .then((updated) => {
                setAppointments((current) =>
                    current.map((a) => a.id === id ? updated : a)
                );
            })
            .catch((err) => {
                const message = getErrorMessage(err, 'Не удалось изменить статус');
                setStatusError(`Изменение статуса приёма. ${message}`);
            });
    }

    function markNoShow(id) {
        if (!confirm('Отметить, что пациент не пришёл? Отменить это будет нельзя.')) {
            return;
        }
        changeStatus(id, 'no-show');
    }
    return (
        <div>
            <div className={styles.cabinetTabs} role="group" aria-label="Разделы кабинета врача">
                <button
                    type="button"
                    aria-pressed={section === 'appointments'}
                    onClick={() => setSection('appointments')}
                >
                    Мои приёмы
                </button>
                <button
                    type="button"
                    aria-pressed={section === 'profile'}
                    onClick={() => setSection('profile')}
                >
                    Мой профиль
                </button>
            </div>

            {section === 'profile' && (
                <section className={styles.profileCard}>
                    <h1>Мой профиль</h1>
                    <DoctorProfile />
                </section>
            )}

            {section === 'appointments' && (
                <>
                    {isLoading && <p>Загрузка…</p>}
                    {error && <p className="errorMessage" role="alert">{error}</p>}
                    <div className={styles.top}>
                        <h1>Приёмы на {new Date(day).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}</h1>
                        {statusError && (
                            <p className="errorMessage" role="alert">{statusError}</p>
                        )}
                        <div className={styles.arrows}>
                            <button className={styles.arrow} onClick={() => shiftDay(-1)}>‹</button>
                            <input className={styles.dateInput} type="date" value={day} onChange={(e) => {
                                setDay(e.target.value);
                            }} />
                            <button className={styles.arrow} onClick={() => shiftDay(1)}>›</button>
                        </div>
                    </div>
                    {!isLoading && !error && dayAppointments.length === 0 && <p>Приёмов нет</p>}
                    <div className={styles.list}>
                        {dayAppointments.map((appointment) => (
                            <div key={appointment.id} className={styles.row}>
                                <div className={styles.timeBox}>
                                    <span className={styles.time}>{appointment.starts_at.slice(11, 16)}</span>
                                    <span className={styles.duration}>{appointment.service.duration_min} мин</span>
                                </div>
                                <div className={styles.info}>
                                    <span className={styles.patient}>{appointment.patient.user.full_name}</span>
                                    <span className={styles.service}>{appointment.service.name}</span>
                                    <span className={styles.service}>кабинет {appointment.cabinet.number}</span>
                                    <div className={styles.tags}>
                                        <span className={`${styles.status} ${styles[appointment.status]}`}>{statusNames[appointment.status]}</span>
                                        {isFilled(appointment.patient.allergies) && <span className={styles.alert}>Аллергии: {appointment.patient.allergies}</span>}
                                        {isFilled(appointment.patient.chronic_diseas) && <span className={styles.alert}>Хронические болезни: {appointment.patient.chronic_diseas}</span>}
                                        {appointment.status === 'completed' && <MedicalRecord appointmentId={appointment.id} editable />}
                                        {appointment.status === 'completed' && (
                                            <AppointmentComment appointmentId={appointment.id} />
                                        )}
                                    </div>


                                </div>
                                <div className={styles.actions}>
                                    {canMark(appointment) && <button onClick={() => changeStatus(appointment.id, 'completed')}>Завершить</button>}
                                    {canMark(appointment) && <button className="danger" onClick={() => markNoShow(appointment.id)}>Неявка</button>}
                                </div>
                            </div>
                        ))}
                    </div>
                </>
            )}
        </div>
    )
}

function DoctorProfile() {
    const [profile, setProfile] = useState(null);
    const [draft, setDraft] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [saveError, setSaveError] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [notice, setNotice] = useState('');
    useEffect(() => {
    if (!notice) return;

    const timer = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(timer);
}, [notice]);

    useEffect(() => {
        const controller = new AbortController();
        authFetch('/api/v1/doctors/me/', { signal: controller.signal })
            .then(handleResponse)
            .then((doctor) => {
                if (!controller.signal.aborted) setProfile(doctor);
            })
            .catch((err) => {
                if (controller.signal.aborted) return;
                setLoadError(getErrorMessage(err, 'Не удалось загрузить профиль врача.'));
            });

        return () => controller.abort();
    }, []);

    function startEditing() {
        setNotice('');
        setSaveError('');
        setDraft({
            full_name: profile.user.full_name,
            email: profile.user.email ?? '',
            phone: profile.user.phone,
            bio: profile.bio,
            photo_url: profile.photo_url,
            experience_years: String(profile.experience_years),
        });
    }

    function changeField(event) {
        const { name, value } = event.target;
        setDraft((current) => ({ ...current, [name]: value }));
    }

    async function saveProfile(event) {
        event.preventDefault();
        if (isSaving) return;

        setSaveError('');
        if (!draft.full_name.trim()) {
            setSaveError('Укажите ФИО.');
            return;
        }

        if (profile.user.email && !draft.email.trim()) {
            setSaveError('Введите новую почту. Удаление почты пока недоступно.');
            return;
        }
        setIsSaving(true);


        try {
            const response = await authFetch('/api/v1/doctors/me/', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    full_name: draft.full_name.trim(),
                    phone: draft.phone.trim(),
                    ...(draft.email.trim() ? { email: draft.email.trim() } : {}),
                    bio: draft.bio.trim(),
                    photo_url: draft.photo_url.trim(),
                    experience_years: Number(draft.experience_years),
                }),
            });

            setProfile(await handleResponse(response));
            setDraft(null);
            setNotice('Профиль сохранён.');
            const conflictMessages = {
                'Email already registered': 'Эта почта уже занята.',
                'Phone already registered': 'Этот телефон уже занят.',
            };

            setSaveError(
                conflictMessages[err.detail] ||
                getErrorMessage(err, 'Не удалось сохранить профиль врача.')
            );
        } finally {
            setIsSaving(false);
        }
    }

    if (loadError) {
        return <p className="errorMessage" role="alert">{loadError}</p>;
    }

    if (!profile) {
        return <p>Загрузка профиля…</p>;
    }

    const specializations = profile.specializations
        .map(({ specialization }) => specialization.name)
        .join(', ');
    const cabinets = profile.cabinets.map(({ number }) => number).join(', ');

    return (
        <>
            <dl className={styles.profileDetails}>
                <dt>ФИО</dt>
                <dd>{profile.user.full_name}</dd>
                <dt>Email</dt>
                <dd>{profile.user.email || '—'}</dd>
                <dt>Телефон</dt>
                <dd>{profile.user.phone || '—'}</dd>
                <dt>Специальности</dt>
                <dd>{specializations || '—'}</dd>
                <dt>Кабинеты</dt>
                <dd>{cabinets || '—'}</dd>

                {!draft && (
                    <>
                        <dt>Описание</dt>
                        <dd>{profile.bio || '—'}</dd>
                        <dt>Ссылка на фото</dt>
                        <dd>{profile.photo_url || '—'}</dd>
                        <dt>Стаж, лет</dt>
                        <dd>{profile.experience_years}</dd>
                    </>
                )}
            </dl>

            {notice && (
    <div className={styles.profileToast} role="status">
        {notice}
    </div>
)}

            {draft ? (
                <form className={styles.profileForm} onSubmit={saveProfile}>
                    <fieldset disabled={isSaving}>
                        <label>
                            ФИО
                            <input name="full_name" required maxLength={100}
                                value={draft.full_name} onChange={changeField} />
                        </label>
                        <label>
                            Почта
                            <input type="email" name="email" maxLength={50}
                                value={draft.email} onChange={changeField} />
                        </label>
                        <label>
                            Телефон
                            <input type="tel" name="phone" required pattern="[+][0-9]{11}"
                                placeholder="+79991234567" title="Плюс и 11 цифр без пробелов"
                                value={draft.phone} onChange={changeField} />
                        </label>
                        <label>
                            Описание
                            <textarea name="bio" rows={4} value={draft.bio} onChange={changeField} />
                        </label>
                        <label>
                            Ссылка на фото
                            <input name="photo_url" maxLength={255} value={draft.photo_url} onChange={changeField} />
                        </label>
                        <label>
                            Стаж, лет
                            <input
                                type="number"
                                name="experience_years"
                                min={0}
                                max={2147483647}
                                step={1}
                                required
                                value={draft.experience_years}
                                onChange={changeField}
                            />
                        </label>
                        {saveError && <p className="errorMessage" role="alert">{saveError}</p>}
                        <div className={styles.profileActions}>
                            <button type="submit">{isSaving ? 'Сохраняем…' : 'Сохранить'}</button>
                            <button type="button" onClick={() => setDraft(null)}>Отмена</button>
                        </div>
                    </fieldset>
                </form>
            ) : (
                <div className={styles.profileActions}>
                    <button type="button" onClick={startEditing}>Редактировать профиль</button>
                </div>
            )}
        </>
    );
}


export default DoctorCabinetPage;