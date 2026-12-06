import { useEffect, useState } from 'react';
import { authFetch, getJson } from '../../api/client';
import { getErrorMessage, handleResponse } from '../../utils/errors';
import styles from './AdminPage.module.css';

const cabinetTypes = [
  { value: 'general', label: 'Общий' },
  { value: 'surgical', label: 'Хирургический' },
  { value: 'roentgen', label: 'Рентген' },
];

function typeLabel(value) {
  const type = cabinetTypes.find((item) => item.value === value);
  return type ? type.label : value;
}


function AdminCabinets() {
  const [cabinets, setCabinets] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [formError, setFormError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [number, setNumber] = useState('');
  const [type, setType] = useState('general');

  useEffect(() => {
    getJson('/api/v1/cabinets/')
      .then((data) => setCabinets(data))
      .catch((err) => {
        const message = getErrorMessage(err, 'Не удалось загрузить кабинеты');
        setLoadError(`Загрузка кабинетов. ${message}`);
      })
      .finally(() => setIsLoading(false));
  }, []);

  function resetForm() {
    setNumber('');
    setType('general');
    setEditingId(null);
    setShowForm(false);
    setFormError(null);
  }

  function startCreate() {
    resetForm();
    setShowForm(true);
  }

  function startEdit(cabinet) {
    setNumber(String(cabinet.number));
    setType(cabinet.type);
    setEditingId(cabinet.id);
    setShowForm(true);
    setFormError(null);
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (isSaving) return;
    const value = Number(number);

    if (!Number.isInteger(value) || value <= 0) {
      setFormError('Номер кабинета — целое число больше нуля');
      return;
    }
    if (cabinets.some((item) => item.number === value && item.id !== editingId)) {
      setFormError('Кабинет с таким номером уже есть');
      return;
    }

    const url = editingId ? `/api/v1/cabinets/${editingId}/` : '/api/v1/cabinets/';
    const method = editingId ? 'PUT' : 'POST';

    setFormError(null);
    setIsSaving(true);

    authFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ number: value, type }),
    })
      .then(handleResponse)
      .then((data) => {
        setCabinets((current) =>
          editingId
            ? current.map((item) => item.id === data.id ? data : item)
            : [...current, data]
        );
        resetForm();
      })
      .catch((err) => {
        const message = getErrorMessage(err, 'Не удалось сохранить кабинет');
        setFormError(`Сохранение кабинета. ${message}`);
      })
      .finally(() => setIsSaving(false));
  }

  function remove(id) {
    if (!confirm('Удалить кабинет?')) return;

    setDeleteError(null);

    authFetch(`/api/v1/cabinets/${id}/`, { method: 'DELETE' })
      .then(async (response) => {
        if (!response.ok) await handleResponse(response);

        setCabinets((current) => current.filter((item) => item.id !== id));
      })
      .catch((err) => {
        const message = getErrorMessage(err, 'Не удалось удалить кабинет');
        setDeleteError(`Удаление кабинета. ${message}`);
      });
  }
  if (isLoading) {
    return <p>Загрузка…</p>;
  }

  if (loadError) {
    return <p className="errorMessage" role="alert">{loadError}</p>;
  }
  return (
    <div>
      <div className={styles.top}>
        <h1>Кабинеты</h1>
        {deleteError && (
          <p className="errorMessage" role="alert">{deleteError}</p>
        )}
        <button onClick={startCreate}>Добавить кабинет</button>
      </div>

      {showForm && (
        <div className={styles.formCard}>
          <h2>{editingId ? 'Изменить кабинет' : 'Новый кабинет'}</h2>
          <form className={styles.form} onSubmit={handleSubmit}>
            <label className={styles.field}>
              Номер
              <input
                type="number"
                min="1"
                className={styles.input}
                value={number}
                onChange={(e) => setNumber(e.target.value)}
              />
            </label>
            <label className={styles.field}>
              Тип
              <select className={styles.input} value={type} onChange={(e) => setType(e.target.value)}>
                {cabinetTypes.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </label>
            {formError && <p className={styles.formError} role="alert">{formError}</p>}
            <div className={styles.rowActions}>
              <button type="submit" className={styles.submit} disabled={isSaving}>{isSaving ? 'Сохраняем…' : editingId ? 'Сохранить' : 'Добавить'}</button>
              <button type="button" className="secondary" onClick={resetForm}>Отмена</button>
            </div>
          </form>
        </div>
      )}
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.th}>Номер</th>
              <th className={styles.th}>Тип</th>
              <th className={styles.th}></th>
            </tr>
          </thead>
          <tbody>
            {cabinets.map((cabinet) => (
              <tr key={cabinet.id}>
                <td className={styles.td}>{cabinet.number}</td>
                <td className={styles.td}>{typeLabel(cabinet.type)}</td>
                <td className={styles.td}>
                  <div className={styles.rowActions}>
                    <button onClick={() => startEdit(cabinet)} className="secondary">Изменить</button>
                    <button onClick={() => remove(cabinet.id)} className="danger">Удалить</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cabinets.length === 0 && <p className={styles.empty}>Кабинетов пока нет.</p>}
    </div>
  );
}
export default AdminCabinets;