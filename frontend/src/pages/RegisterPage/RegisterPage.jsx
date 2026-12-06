import styles from './RegisterPage.module.css';
import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import { formatPhone } from '../../utils/phone';
import { handleResponse, getErrorMessage } from '../../utils/errors';

const serverErrors = {
  'Email already registered': 'Этот email уже зарегистрирован',
  'Phone already registered': 'Этот телефон уже зарегистрирован',
};

function RegisterPage(){
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [phoneDigits, setPhoneDigits] = useState('');
    const [full_name, setFullName] = useState('');
    const [error, setError] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const { login } = useAuth();
    const navigate = useNavigate();
    const [showPassword, setShowPassword] = useState(false);

    async function handleSubmit(e) {
        e.preventDefault();

        if (isSubmitting) return;

        setError(null);

        if (!full_name.trim()) {
            setError('Введите ФИО');
            return;
        }

        if (phoneDigits.length !== 10) {
            setError('Введите телефон полностью');
            return;
        }

        if (password.length < 8) {
            setError('Пароль должен быть не короче 8 символов');
            return;
        }

        setIsSubmitting(true);

        let registered = false;

        try {
            const response = await fetch('/api/v1/auth/register/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    full_name: full_name.trim(),
                    email: email.trim().toLowerCase(),
                    phone: '+7' + phoneDigits,
                    password,
                }),
            });

            if (!response.ok) {
                await handleResponse(response);
            }

            registered = true;

            const loginResponse = await fetch('/api/v1/auth/login/', {
                method: 'POST',
                body: new URLSearchParams({
                    username: email.trim().toLowerCase(),
                    password,
                }),
            });

            const data = await handleResponse(loginResponse);

            if (!data?.access_token || !data?.refresh_token) {
                throw new Error('Некорректный ответ сервера');
            }

            login(data.access_token, data.refresh_token);
            navigate('/');

        } catch (err) {
            if (registered) {
                setError(
                    'Регистрация прошла успешно, но автоматически войти не удалось. Войдите вручную.'
                );
                return;
            }

            const message = typeof err.detail === 'string'
                ? serverErrors[err.detail]
                : null;

            setError(
                message || getErrorMessage(err, 'Не удалось зарегистрироваться')
            );
        } finally {
            setIsSubmitting(false);
        }
    }
    return (
        <div className={styles.page}>
            <h1 className={styles.h1}>Регистрация</h1>
            <form className={styles.form} onSubmit={handleSubmit}>
                <label className={styles.field}>
                    ФИО 
                    <input type="text" className={styles.input} 
                    value={full_name}
                    onChange={(e) => setFullName(e.target.value)}/>
                </label>
                <label className={styles.field}>
                    Email 
                    <input type="email" className={styles.input} 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}/>
                </label>
                <label className={styles.field}>
                    Телефон 
                    <input type="tel" className={styles.input}
                    value={formatPhone(phoneDigits)}
                    onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '');
                        setPhoneDigits(digits.slice(1, 11));
                    }} />
                </label>
                <label className={styles.field}>
                    Пароль 
                    <div className={styles.passwordBox}>
                        <input
                            type={showPassword ? 'text' : 'password'}
                            className={styles.input}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                        <button type="button" className={styles.showButton} onClick={() => setShowPassword(!showPassword)}>
                            {showPassword ? 'Скрыть' : 'Показать'}
                        </button>
                    </div>
                </label>
                {error && <p className={styles.error}>{error}</p>}
                <button type="submit" className={styles.button} disabled={isSubmitting} >{isSubmitting ? 'Регистрация...' : 'Зарегистрироваться'}</button>
                <Link className={styles.login} to="/login">Войти</Link>
            </form>
        </div>
    )   
}
export default RegisterPage;