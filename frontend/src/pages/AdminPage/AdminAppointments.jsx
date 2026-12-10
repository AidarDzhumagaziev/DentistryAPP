import { useEffect, useState } from 'react';
import { getErrorMessage, handleResponse } from '../../utils/errors';
import { authFetch, getJson } from '../../api/client';
import { statusNames } from '../../data/mockAppointments';
import FilterButtons from '../../components/FilterButtons/FilterButtons';
import styles from './AdminPage.module.css';

const statusFilters = [
    { id: 'scheduled', name: 'Ждут подтверждения' },
    { id: 'confirmed', name: 'Подтверждены' },
    { id: 'completed', name: 'Завершены' },
    { id: 'cancelled', name: 'Отменены' },
    { id: 'no_show', name: 'Неявки' },
];

function formatDateTime(value) {
    return `${new Date(value).toLocaleDateString('ru-RU')} ${value.slice(11, 16)}`;
}

function loadAppointments(query, doctorId, status) {
    const params = new URLSearchParams({ limit: '1000' });
    const text = query.trim().replace(/\s+/g, ' ');
    const digits = text.replace(/\D/g, '');
    const isPhoneQuery = digits.length > 0 && /^[+\d\s()-]+$/.test(text);

    if (text) {
        params.set('search', isPhoneQuery ? digits.replace(/^8(?=9\d)/, '7') : text);
    }
    if (doctorId) params.set('doctor_id', doctorId);
    if (status !== null) params.set('status', status);

    return authFetch(`/api/v1/admin/appointments/?${params}`).then(handleResponse);
}
function AdminAppointments() {
    const [doctors, setDoctors] = useState([]);
    const [doctorId, setDoctorId] = useState('');
    const [status, setStatus] = useState('scheduled');
    const [appointments, setAppointments] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [doctorsError, setDoctorsError] = useState(null);
    const [statusError, setStatusError] = useState(null);
    const [date, setDate] = useState('');
    const [query, setQuery] = useState('');

    useEffect(() => {
        getJson('/api/v1/doctors/')
            .then(setDoctors)
            .catch((err) => setDoctorsError(
                getErrorMessage(err, 'Не удалось загрузить список врачей')
            ));
    }, []);

    useEffect(() => {
        let ignore = false;
        setIsLoading(true);
        setError(null);

        const timer = setTimeout(() => {
            loadAppointments(query, doctorId, status)
                .then((data) => {
                    if (!ignore) setAppointments(data);
                })
                .catch((err) => {
                    if (!ignore) setError(getErrorMessage(err, 'Не удалось загрузить записи'));
                })
                .finally(() => {
                    if (!ignore) setIsLoading(false);
                });
        }, query.trim() ? 300 : 0);

        return () => {
            ignore = true;
            clearTimeout(timer);
        };
    }, [query, doctorId, status]);

    function changeStatus(id, action) {
        setStatusError(null);

        authFetch(`/api/v1/appointments/${id}/${action}`, { method: 'PATCH' })
            .then(handleResponse)
            .then((updated) => {
                setAppointments((current) =>
                    current.map((item) => item.id === id ? updated : item)
                );
            })
            .catch((err) => {
                const message = getErrorMessage(err, 'Не удалось изменить статус записи');
                setStatusError(`Изменение статуса записи. ${message}`);
            });
    }

    function cancelAppointment(id) {
        if (!confirm('Отменить запись? Пациенту придётся записаться заново.')) {
            return;
        }
        changeStatus(id, 'cancel-by-admin');
    }

    const shown = appointments
        .filter((appointment) =>
            date === '' || appointment.starts_at.slice(0, 10) === date
        )
        .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));

    return (
        <div>
            <div className={styles.top}>
                <h1>Записи</h1>
            </div>
            {statusError && (
                <p className="errorMessage" role="alert">{statusError}</p>
            )}
            {isLoading && <p role="status">Загружаем записи…</p>}
            {error && <p className="errorMessage" role="alert">{error}</p>}
            {doctorsError && <p className="errorMessage" role="alert">{doctorsError}</p>}
            <div className={styles.toolbar}>
                <div className={styles.formGrid}>
                    <label className={styles.field}>
                        Поиск по записям
                        <input
                            type="search"
                            className={styles.input}
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="ФИО, телефон или услуга"
                        />
                    </label>
                    <label className={styles.field}>
                        Врач
                        <select className={styles.input} value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                            <option value="">Все врачи</option>
                            {doctors.map((doctor) => (
                                <option key={doctor.user_id} value={doctor.user_id}>{doctor.user.full_name}</option>
                            ))}
                        </select>
                    </label>
                    <label className={styles.field}>
                        Дата
                        <input type="date" className={styles.input} value={date} onChange={(e) => setDate(e.target.value)} />
                    </label>
                    {date && (
                        <button type="button" className="secondary" onClick={() => setDate('')}>Все даты</button>
                    )}
                </div>
            </div>

            <div className={styles.filtersRow}>
                <FilterButtons items={statusFilters} selectedId={status} onSelect={setStatus} />
            </div>

            {!isLoading && !error && shown.length === 0 && (
                <p className={styles.empty}>
                    {query.trim() ? 'Записи не найдены.' : 'Нет записей по выбранным фильтрам.'}
                </p>
            )}

            {!isLoading && !error && shown.length > 0 && (
                <div className={styles.tableWrap}>
                    <table className={styles.table}>
                        <thead>
                            <tr>
                                <th className={styles.th}>Дата и время</th>
                                <th className={styles.th}>Врач</th>
                                <th className={styles.th}>Пациент</th>
                                <th className={styles.th}>Услуга</th>
                                <th className={styles.th}>Статус</th>
                                <th className={styles.th}></th>
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map((item) => (
                                <tr key={item.id}>
                                    <td className={styles.td}>{formatDateTime(item.starts_at)}</td>
                                    <td className={styles.td}>{item.doctor.user.full_name}</td>
                                    <td className={styles.td}>
                                        {item.patient.user.full_name}
                                        <br />
                                        <a href={`tel:${item.patient.user.phone}`} className={styles.muted}>{item.patient.user.phone}</a>
                                    </td>
                                    <td className={styles.td}>{item.service.name}</td>
                                    <td className={styles.td}>{statusNames[item.status]}</td>
                                    <td className={styles.td}>
                                        <div className={`${styles.rowActions} ${styles.appointmentActions}`}>
                                            {item.status === 'scheduled' && (
                                                <button onClick={() => changeStatus(item.id, 'confirm')}>Подтвердить</button>
                                            )}
                                            {(item.status === 'scheduled' || item.status === 'confirmed') && (
                                                <button className="danger" onClick={() => cancelAppointment(item.id)}>Отменить</button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

export default AdminAppointments;