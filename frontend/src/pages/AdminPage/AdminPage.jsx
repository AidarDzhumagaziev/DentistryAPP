import { getJson, authFetch } from '../../api/client';
import { getErrorMessage, handleResponse } from '../../utils/errors';
import styles from './AdminPage.module.css';
import { useState, useEffect } from 'react';
import AdminCabinets from './AdminCabinets';
import AdminSchedules from './AdminSchedules';
import AdminAppointments from './AdminAppointments';
import FilterButtons from '../../components/FilterButtons/FilterButtons';
import AdminDoctors from './AdminDoctors';
import AdminPatients from './AdminPatients';

const sections = [
    { id: 'services', label: 'Услуги' },
    { id: 'doctors', label: 'Врачи' },
    { id: 'cabinets', label: 'Кабинеты' },
    { id: 'schedules', label: 'Графики работы' },
    { id: 'appointments', label: 'Записи' },
    { id: 'patients', label: 'Пациенты' },
];

const cabinetBySpecialization = new Map([
    ['терапевт', { type: 'general', label: 'Общий' }],
    ['гигиенист', { type: 'general', label: 'Общий' }],
    ['хирург', { type: 'surgical', label: 'Хирургический' }],
    ['рентгенолог', { type: 'roentgen', label: 'Рентген' }],
]);

function AdminPage() {
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [services, setServices] = useState([]);
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [price, setPrice] = useState('');
    const [duration, setDuration] = useState('');
    const [buffer, setBuffer] = useState('');
    const [specializationId, setSpecializationId] = useState('');
    const [needConsult, setNeedConsult] = useState(false);
    const [isConsultation, setIsConsultation] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [section, setSection] = useState('services');
    const [editingId, setEditingId] = useState(null);
    const [filterId, setFilterId] = useState(null);
    const [formError, setFormError] = useState(null);
    const [isSaving, setIsSaving] = useState(false);
    const [saveMessage, setSaveMessage] = useState(null);
    const [invalidFields, setInvalidFields] = useState([]);

    function getSectionClass(id) {
        if (id === section) {
            return `${styles.menuItem} ${styles.menuActive}`;
        }
        return styles.menuItem
    }
    function validationProps(name) {
        return {
            'aria-invalid': invalidFields.includes(name) || undefined,
            onInput: () => {
                setInvalidFields((current) => current.filter((field) => field !== name));
            },
        };
    }
    function resetForm() {
        setFormError(null);
        setInvalidFields([]);
        setName('');
        setDescription('');
        setPrice('');
        setDuration('');
        setBuffer('');
        setSpecializationId('');
        setNeedConsult(false);
        setIsConsultation(false);
        setEditingId(null);
        setShowForm(false);
    }
    function toggleForm() {
        if (showForm) {
            resetForm();
        } else {
            setShowForm(true);
        }
    }
    function startEdit(service) {
        setFormError(null);
        setInvalidFields([]);
        setName(service.name);
        setDescription(service.description);
        setPrice(Number(service.price_from));
        setDuration(service.duration_min);
        setBuffer(service.buffer_min);
        setSpecializationId(service.specialization_id);
        setNeedConsult(service.requires_consultation);
        setIsConsultation(service.is_consultation);
        setEditingId(service.id);
        setShowForm(true);
    }
    function translateError(detail) {
        if (typeof detail !== 'string') {
            return 'Не удалось сохранить услугу';
        }

        if (detail.includes('already exists')) {
            return 'Услуга с таким названием уже существует';
        }

        if (detail.includes('Service not found')) {
            return 'Услуга не найдена';
        }

        if (detail.includes('Specialization not found')) {
            return 'Специальность не найдена';
        }

        if (detail.includes('Not authenticated')) {
            return 'Необходимо авторизоваться';
        }

        if (detail.includes('Forbidden')) {
            return 'Недостаточно прав для выполнения операции';
        }

        return 'Не удалось сохранить услугу. Проверьте введённые данные';
    }
    function handleSubmit(e) {
        e.preventDefault();

        if (isSaving) return;
        setSaveMessage(null);
        setFormError(null);
        setInvalidFields([]);
        if (!cabinetRule) {
            setFormError(specializationId
                ? 'Для этой специальности не настроен тип кабинета.'
                : 'Выберите специальность.');
            return;
        }
        if (isConsultation && needConsult) {
            setFormError(
                'Консультация не может требовать предварительной консультации. Снимите одну из галочек.'
            );
            return;
        }

        const otherConsultation = services.find(
            (s) =>
                s.is_consultation &&
                s.specialization_id === Number(specializationId) &&
                s.id !== editingId
        );

        if (isConsultation && otherConsultation) {
            setFormError(
                `Для этой специальности уже существует консультация «${otherConsultation.name}».`
            );
            return;
        }

        setIsSaving(true);
        const url = editingId ? `/api/v1/services/${editingId}/` : '/api/v1/services/';
        const method = editingId ? 'PUT' : 'POST';

        authFetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: name,
                description: description,
                specialization_id: Number(specializationId),
                price_from: Number(price),
                duration_min: Number(duration),
                buffer_min: Number(buffer),
                cabinet_type: cabinetRule.type,
                requires_consultation: needConsult,
                is_consultation: isConsultation,
            })
        })
            .then(async (response) => {
                const data = await response.json().catch(() => null);

                if (!response.ok) {
                    if (response.status >= 500) {
                        throw new Error('Внутренняя ошибка сервера');
                    }

                    if (Array.isArray(data?.detail)) {
                        const fields = {
                            name: 'Название',
                            description: 'Описание',
                            price_from: 'Стоимость',
                            duration_min: 'Длительность приёма',
                            buffer_min: 'Перерыв между приёмами',
                            cabinet_type: 'Тип кабинета',
                            specialization_id: 'Специальность',
                        };

                        const messages = data.detail.map((err) => {
                            const field = fields[err.loc?.at(-1)] || 'Поле';
                            switch (err.type) {
                                case 'missing':
                                    return `Заполните поле «${field}»`;

                                case 'greater_than':
                                    return `Значение поля «${field}» должно быть больше ${err.ctx?.gt}`;

                                case 'greater_than_equal':
                                    return `Значение поля «${field}» должно быть не меньше ${err.ctx?.ge}`;

                                case 'less_than':
                                    return `Значение поля «${field}» должно быть меньше ${err.ctx?.lt}`;

                                case 'less_than_equal':
                                    return `Значение поля «${field}» должно быть не больше ${err.ctx?.le}`;

                                case 'string_too_short':
                                    return `В поле «${field}» недостаточно символов`;

                                case 'string_too_long':
                                    return `В поле «${field}» слишком много символов`;

                                case 'int_parsing':
                                case 'int_type':
                                case 'int_from_float':
                                    return `Введите целое число в поле «${field}»`;

                                case 'float_parsing':
                                case 'float_type':
                                    return `Введите число в поле «${field}»`;

                                case 'enum':
                                    return `Выберите допустимое значение поля «${field}»`;

                                default:
                                    return `Некорректное значение поля «${field}»`;
                            }
                        });
                        setInvalidFields(
                            data.detail
                                .map((item) => item.loc?.at(-1))
                                .filter((name) => typeof name === 'string')
                        );
                        throw new Error(messages.join('. '));
                    }

                    throw new Error(translateError(data?.detail));
                }

                if (!data) {
                    throw new Error('Сервер вернул некорректный ответ');
                }

                return data;
            })
            .then((data) => {
                if (editingId) {
                    setServices(services.map((s) => (s.id === data.id ? data : s)));
                } else {
                    setServices([...services, data]);
                }
                resetForm();
                setSaveMessage(editingId ? 'Изменения сохранены.' : 'Услуга добавлена.');
            })
            .catch((err) => {
                setFormError(
                    err instanceof TypeError
                        ? 'Не удалось подключиться к серверу'
                        : err.message
                );
            })
            .finally(() => setIsSaving(false));
    }

    useEffect(() => {
        getJson('/api/v1/services/')
            .then((data) => setServices(data))
            .catch(() => setError('Не удалось загрузить услуги'))
            .finally(() => setIsLoading(false));
    }, []);

    const [specializations, setSpecializations] = useState([]);
    const [specializationsError, setSpecializationsError] = useState(null);
    const selectedSpecialization = specializations.find(
        (item) => item.id === Number(specializationId)
    );

    const cabinetRule = cabinetBySpecialization.get(
        selectedSpecialization?.name.trim().toLowerCase()
    );
    const [deleteError, setDeleteError] = useState(null);

    useEffect(() => {
        getJson('/api/v1/specializations/')
            .then(setSpecializations)
            .catch((err) => {
                setSpecializationsError(
                    getErrorMessage(err, 'Не удалось загрузить специальности')
                );
            });
    }, []);
    const shownServices = services.filter((service) => filterId === null || service.specialization_id === filterId);


    function deleteService(id) {
        if (!confirm('Удалить услугу?')) return;

        setDeleteError(null);

        authFetch(`/api/v1/services/${id}/`, { method: 'DELETE' })
            .then(async (response) => {
                if (!response.ok) await handleResponse(response);

                setServices((current) => current.filter((service) => service.id !== id));
            })
            .catch((err) => {
                const message = getErrorMessage(err, 'Не удалось удалить услугу');
                setDeleteError(`Удаление услуги. ${message}`);
            });
    }
    if (isLoading) {
        return <p>Загрузка…</p>;
    }

    if (error) {
        return <p>{error}</p>;
    }
    return (
        <div className={styles.layout}>

            <nav className={styles.sidebar}>
                {sections.map((s) => (
                    <button key={s.id} className={getSectionClass(s.id)} onClick={() => setSection(s.id)}>
                        {s.label}
                    </button>
                ))}
            </nav>
            <div className={styles.content}>
                {section === 'services' && (<div>
                    <div className={styles.top}>
                        <h1>Услуги</h1>
                        <button onClick={toggleForm}>
                            {showForm ? 'Отмена' : 'Добавить услугу'}
                        </button>
                    </div>
                    {saveMessage && <p role="status">{saveMessage}</p>}
                    {deleteError && (
                        <p className="errorMessage" role="alert">{deleteError}</p>
                    )}

                    {showForm && (<div className={styles.formCard}>
                        <h2>{editingId ? 'Изменить услугу' : 'Новая услуга'}</h2>
                        <form className={styles.form} onSubmit={handleSubmit}>
                            <label className={styles.field}>
                                Название
                                <input type="text" className={styles.input} {...validationProps('name')}
                                    value={name}
                                    onChange={(e) => setName(e.target.value)} />
                            </label>
                            <label className={styles.field}>
                                Описание
                                <textarea rows="3" className={styles.input} {...validationProps('description')}
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)} />
                            </label>
                            <label className={styles.field}>
                                Цена от
                                <input type="number" className={styles.input} {...validationProps('price_from')}
                                    value={price}
                                    onChange={(e) => setPrice(e.target.value)} />
                            </label>
                            <label className={styles.field}>
                                Длительность, мин
                                <input type="number" className={styles.input} {...validationProps('duration_min')}
                                    value={duration}
                                    onChange={(e) => setDuration(e.target.value)} />
                            </label>
                            <label className={styles.field}>
                                Пауза до следующего пациента, мин
                                <input type="number" min="0" max="60" className={styles.input} {...validationProps('buffer_min')}
                                    value={buffer}
                                    onChange={(e) => setBuffer(e.target.value)} />
                            </label>
                            <label className={styles.field}>
                                Специальность
                                <select className={styles.input} {...validationProps('specialization_id')} value={specializationId} onChange={(e) => setSpecializationId(e.target.value)}>
                                    <option value="">Выберите…</option>
                                    {specializations.map((s) => (
                                        <option key={s.id} value={s.id}>{s.name}</option>
                                    ))}
                                </select>
                            </label>
                            <div className={styles.field}>
                                <span>Тип кабинета</span>
                                <output
                                    className={styles.input}
                                    aria-invalid={invalidFields.includes('cabinet_type') || undefined}
                                >
                                    {cabinetRule?.label ?? (specializationId
                                        ? 'Тип кабинета не настроен'
                                        : 'Сначала выберите специальность')}
                                </output>
                            </div>
                            <label className={styles.checkField}>
                                <input type="checkbox" checked={needConsult} onChange={(e) => setNeedConsult(e.target.checked)} />
                                Нужна консультация
                            </label>
                            <label className={styles.checkField}>
                                <input type="checkbox" checked={isConsultation} onChange={(e) => setIsConsultation(e.target.checked)} />
                                Это консультация специальности
                            </label>
                            {formError && (
                                <p className={styles.formError} role="alert">
                                    {formError}
                                </p>
                            )}

                            <button
                                type="submit"
                                className={styles.submit}
                                disabled={isSaving || Boolean(specializationsError)}>
                                {isSaving ? 'Сохранение...' : editingId ? 'Сохранить' : 'Добавить'}
                            </button>
                        </form>
                    </div>)}
                    {specializationsError ? (
                        <p className="errorMessage" role="alert">
                            Фильтры и сохранение услуги недоступны. {specializationsError}
                        </p>
                    ) : (
                        <div className={styles.filtersRow}>
                            <FilterButtons
                                items={specializations}
                                selectedId={filterId}
                                onSelect={setFilterId}
                            />
                        </div>
                    )}
                    <div className={styles.tableWrap}>
                        <table className={styles.table}>
                            <thead>
                                <tr>
                                    <th className={styles.th}>Название</th>
                                    <th className={styles.th}>Цена</th>
                                    <th className={styles.th}>Длительность</th>
                                    <th className={styles.th}>Консультация</th>
                                    <th className={styles.th}></th>
                                </tr>
                            </thead>
                            <tbody>
                                {shownServices.map((service) => (
                                    <tr key={service.id}>
                                        <td className={styles.td}>{service.name}</td>
                                        <td className={styles.td}>от {Number(service.price_from).toLocaleString('ru-RU')} ₽</td>
                                        <td className={styles.td}>{service.duration_min} мин</td>
                                        <td className={styles.td}>
                                            {service.is_consultation && 'Консультация'}
                                            {service.requires_consultation && 'Нужна консультация'}
                                        </td>
                                        <td className={styles.td}>
                                            <div className={styles.rowActions}>
                                                <button onClick={() => startEdit(service)} className="secondary">Изменить</button>
                                                <button onClick={() => deleteService(service.id)} className="danger">Удалить</button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {shownServices.length === 0 && (
                        <p className={styles.empty}>По этой специальности услуг нет.</p>
                    )}
                </div>)}
                {section === 'cabinets' && <AdminCabinets />}
                {section === 'schedules' && <AdminSchedules />}
                {section === 'appointments' && <AdminAppointments />}
                {section === 'doctors' && <AdminDoctors />}
                {section === 'patients' && <AdminPatients />}
            </div>
        </div>
    )
}
export default AdminPage;