import styles from './LoginPage.module.css';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { handleResponse, getErrorMessage } from '../../utils/errors';

function LoginPage(){
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const { login } = useAuth();
    const [error, setError] = useState(null);
    const navigate = useNavigate();
    const location = useLocation();
    const from = location.state ? location.state.from : { pathname: '/' };
    const [showPassword, setShowPassword] = useState(false);

    function handleSubmit(e) {
        e.preventDefault();
        setError(null);
        fetch('/api/v1/auth/login/', {
            method: 'POST',
            body: new URLSearchParams({
                username: email.trim().toLowerCase(),
                password: password,
            }),
        })
        .then(handleResponse)
        .then((data) => {
            if (!data?.access_token || !data?.refresh_token) {
                throw new Error('Некорректный ответ сервера');
            }

            login(data.access_token, data.refresh_token);
            navigate(from.pathname, { state: from.state });
        })
        .catch((err) => {
            if (err.status === 401) {
                setError('Неверный email или пароль');
                return;
            }
            setError(getErrorMessage(err, 'Не удалось выполнить вход'));
        });
    }

    return (
        <div className={styles.page}>
            <h1 className={styles.h1}>Вход</h1>
            <form className={styles.form} onSubmit={handleSubmit}>
                <label className={styles.field}>
                    Email 
                    <input type="email" className={styles.input} 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}/>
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
                <button type="submit" className={styles.button}>Войти</button>
                <Link className={styles.register} to="/register">Зарегистрироваться</Link>
            </form>
        </div>
    )   
}
export default LoginPage;