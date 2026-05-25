import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signOut, signInWithEmailAndPassword, updatePassword, createUserWithEmailAndPassword, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, getDocs, getDoc, deleteDoc, updateDoc, enableIndexedDbPersistence } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// --- Configuração & Constantes ---
const firebaseConfig = {
  apiKey: "AIzaSyCjnlYviBn5MU5wQd6KsCsgfVey5Y1HqeI",
  authDomain: "escala-operacional-novo.firebaseapp.com",
  projectId: "escala-operacional-novo",
  storageBucket: "escala-operacional-novo.firebasestorage.app",
  messagingSenderId: "119979994919",
  appId: "1:119979994919:web:ea7c32eefabdf5be048302"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Habilitar persistência offline
enableIndexedDbPersistence(db)
    .catch((err) => {
        if (err.code == 'failed-precondition') {
            console.warn('Persistência falhou: Múltiplas abas abertas.');
        } else if (err.code == 'unimplemented') {
            console.warn('Persistência não suportada neste navegador.');
        }
    });

const SHIFT_CONFIG = {
    'A': { hours: 8, color: 'bg-yellow-200', text: 'text-yellow-800', name: 'Manhã' },
    'B': { hours: 8, color: 'bg-sky-200', text: 'text-sky-800', name: 'Tarde' },
    'C': { hours: 8, color: 'bg-blue-200', text: 'text-blue-800', name: 'Noite' },
    'HA': { hours: 8, color: 'bg-green-200', text: 'text-green-800', name: 'Adm' },
    'VS': { hours: 8, color: 'bg-cyan-200', text: 'text-cyan-800', name: 'Viagem' },
    'IS': { hours: 8, color: 'bg-teal-200', text: 'text-teal-800', name: 'Insp. Saúde' },
    'X': { hours: 0, color: 'bg-gray-100', text: 'text-gray-400', name: 'Folga' },
    'CHE': { hours: 0, color: 'bg-purple-200', text: 'text-purple-800', name: 'Comp. Hora' },
    'FC': { hours: 0, color: 'bg-purple-300', text: 'text-purple-900', name: 'Folga Comp.' },
    'FF': { hours: 0, color: 'bg-orange-200', text: 'text-orange-800', name: 'Feriado' },
    'FA': { hours: 0, color: 'bg-gray-300', text: 'text-gray-900', name: 'Ajuste' },
    'FE': { hours: 0, color: 'bg-pink-200', text: 'text-pink-800', name: 'Férias' },
    'R': { hours: 0, color: 'bg-pink-300', text: 'text-pink-900', name: 'Recesso' },
    'AM': { hours: 0, color: 'bg-red-200', text: 'text-red-800', name: 'Atestado' },
    'LM': { hours: 0, color: 'bg-rose-200', text: 'text-rose-800', name: 'Lic. Mat.' },
    'LP': { hours: 0, color: 'bg-fuchsia-200', text: 'text-fuchsia-800', name: 'Lic. Pat.' },
    'SE': { hours: 0, color: 'bg-slate-300', text: 'text-slate-800', name: 'Sobreaviso' },
    '---': { hours: 0, color: 'bg-white', text: 'text-gray-300', name: 'Vazio' }
};

const ADMIN_EMAILS = ["admin@example.com"];
const ADMIN_NAMES = ["Wilkson", "Adriano", "Admin"];
const MANAGER_NAME = "WILKSON";

// --- Hooks Personalizados ---

const useAuthUser = () => {
    const [user, setUser] = React.useState(null);
    const [userData, setUserData] = React.useState(null);
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
            if (currentUser) {
                setUser(currentUser);
                const userRef = doc(db, `artifacts/${firebaseConfig.projectId}/users`, currentUser.uid);

                try {
                    const userSnap = await getDoc(userRef);
                    const unitsSnap = await getDoc(doc(db, `artifacts/${firebaseConfig.projectId}/schedules`, 'config_units'));
                    const unitsList = unitsSnap.exists() ? (unitsSnap.data().units || []) : [];

                    let data;
                    if (!userSnap.exists()) {
                        const isGlobalAdmin = ADMIN_EMAILS.includes(currentUser.email) || ADMIN_NAMES.some(name => currentUser.displayName?.toLowerCase().includes(name.toLowerCase()));
                        const matchingUnit = unitsList.find(u => u.adminEmail && u.adminEmail.toLowerCase() === currentUser.email.toLowerCase());

                        data = {
                            uid: currentUser.uid,
                            displayName: currentUser.displayName || currentUser.email.split('@')[0],
                            email: currentUser.email,
                            status: (isGlobalAdmin || matchingUnit) ? 'approved' : 'pending',
                            isAdmin: isGlobalAdmin,
                            unitId: matchingUnit ? matchingUnit.id : (isGlobalAdmin ? 'dniz' : null),
                            permissions: (isGlobalAdmin || matchingUnit) ? {
                                canView: true,
                                canEdit: true,
                                canDelete: true,
                                canUpload: true,
                                isUnitAdmin: true
                            } : null
                        };
                        await setDoc(userRef, data);
                    } else {
                        data = userSnap.data();
                        
                        let needsUpdate = false;
                        const matchingUnit = unitsList.find(u => u.adminEmail && u.adminEmail.toLowerCase() === currentUser.email.toLowerCase());
                        if (matchingUnit && (data.unitId !== matchingUnit.id || !data.permissions?.isUnitAdmin)) {
                            data.unitId = matchingUnit.id;
                            data.status = 'approved';
                            data.permissions = {
                                canView: true,
                                canEdit: true,
                                canDelete: true,
                                canUpload: true,
                                isUnitAdmin: true
                            };
                            needsUpdate = true;
                        }

                        if (!data.unitId && data.status === 'approved') {
                            data.unitId = 'dniz';
                            needsUpdate = true;
                        }
                        if (!data.permissions && data.status === 'approved') {
                            data.permissions = data.isAdmin ? {
                                canView: true,
                                canEdit: true,
                                canDelete: true,
                                canUpload: true,
                                isUnitAdmin: true
                            } : {
                                canView: true,
                                canEdit: true,
                                canDelete: false,
                                canUpload: false,
                                isUnitAdmin: false
                            };
                            needsUpdate = true;
                        }

                        const shouldBeGlobalAdmin = ADMIN_EMAILS.includes(currentUser.email) || ADMIN_NAMES.some(name => currentUser.displayName?.toLowerCase().includes(name.toLowerCase()));
                        if (shouldBeGlobalAdmin && !data.isAdmin) {
                            data.isAdmin = true;
                            data.permissions = {
                                canView: true,
                                canEdit: true,
                                canDelete: true,
                                canUpload: true,
                                isUnitAdmin: true
                            };
                            needsUpdate = true;
                        }

                        if (needsUpdate) {
                            await updateDoc(userRef, data);
                        }
                    }
                    setUserData(data);
                } catch (e) {
                    console.error("Erro ao carregar usuário", e);
                }
            } else {
                setUser(null);
                setUserData(null);
            }
            setLoading(false);
        });
        return () => unsubscribe();
    }, []);

    const login = async () => {
        try {
            const provider = new GoogleAuthProvider();
            await signInWithPopup(auth, provider);
        } catch (error) {
            console.error("Login failed", error);
            alert("Erro ao fazer login com Google: " + error.message);
        }
    };

    const loginWithEmail = async (email, password) => {
        try {
            setLoading(true);
            await signInWithEmailAndPassword(auth, email, password);
        } catch (error) {
            console.error("Login email failed", error);
            alert("Erro ao fazer login: E-mail ou senha incorretos.");
            setLoading(false);
        }
    };

    const changePassword = async (newPassword) => {
        try {
            if (!auth.currentUser) return false;
            await updatePassword(auth.currentUser, newPassword);
            return true;
        } catch (error) {
            console.error("Password update failed", error);
            alert("Erro ao alterar senha: " + error.message);
            return false;
        }
    };

    const logout = async () => await signOut(auth);

    return { user, userData, loading, login, loginWithEmail, changePassword, logout };
};

// --- Componentes UI Reutilizáveis ---

const Loader = () => (
    <div className="flex justify-center items-center h-full p-10">
        <i className="fas fa-circle-notch fa-spin text-4xl text-indigo-600"></i>
    </div>
);

const Button = ({ children, onClick, variant = 'primary', className = '', ...props }) => {
    const variants = {
        primary: 'bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:pointer-events-none',
        secondary: 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 disabled:opacity-50',
        danger: 'bg-red-500 text-white hover:bg-red-600 disabled:opacity-50',
        success: 'bg-green-600 text-white hover:bg-green-700 disabled:opacity-50',
        ghost: 'bg-transparent text-gray-500 hover:bg-gray-100 disabled:opacity-50'
    };
    return (
        <button
            onClick={onClick}
            className={`h-12 px-4 rounded-lg font-medium transition-colors shadow-sm flex items-center justify-center gap-2 active:scale-95 ${variants[variant]} ${className}`}
            {...props}
        >
            {children}
        </button>
    );
};

const Select = ({ value, onChange, options, label }) => (
    <div className="w-full relative">
        {label && <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wider">{label}</label>}
        <div className="relative">
            <select
                value={value}
                onChange={onChange}
                className="w-full h-12 pl-4 pr-10 bg-white border border-gray-300 rounded-lg text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 appearance-none"
            >
                {options.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </select>
            <div className="absolute inset-y-0 right-0 flex items-center px-3 pointer-events-none text-gray-500">
                <i className="fas fa-chevron-down text-xs"></i>
            </div>
        </div>
    </div>
);

const OfflineStatus = () => {
    const [isOffline, setIsOffline] = React.useState(!navigator.onLine);

    React.useEffect(() => {
        const handleOnline = () => setIsOffline(false);
        const handleOffline = () => setIsOffline(true);

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    if (!isOffline) return null;

    return (
        <div className="bg-red-500 text-white text-center py-1 text-xs font-bold sticky top-0 z-50">
            <i className="fas fa-wifi-slash mr-2"></i>
            Você está offline. Alterações serão salvas quando a conexão retornar.
        </div>
    );
};

const ProjectionScreen = ({ user, userData, schedule }) => {
    const [refDate, setRefDate] = React.useState('');
    const [targetDate, setTargetDate] = React.useState('');
    const [result, setResult] = React.useState(null);

    const calculate = () => {
        if (!refDate || !targetDate) return;

        const ref = new Date(refDate + 'T00:00:00');
        const target = new Date(targetDate + 'T00:00:00');
        ref.setHours(0, 0, 0, 0);
        target.setHours(0, 0, 0, 0);

        if (target < ref) {
            alert("A data futura deve ser posterior à data de referência.");
            return;
        }

        const diffTime = Math.abs(target - ref);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        const remainder = diffDays % 5;
        let status = '';
        let subStatus = '';
        let color = '';
        let icon = '';

        if (remainder === 1) {
            status = 'TRABALHO';
            subStatus = '1º Dia de Trabalho';
            color = 'bg-blue-100 text-blue-800 border-blue-300';
            icon = 'fa-briefcase';
        } else if (remainder === 2) {
            status = 'TRABALHO';
            subStatus = '2º Dia de Trabalho';
            color = 'bg-blue-200 text-blue-900 border-blue-400';
            icon = 'fa-briefcase';
        } else if (remainder === 3) {
            status = 'TRABALHO';
            subStatus = '3º Dia de Trabalho (Último)';
            color = 'bg-indigo-200 text-indigo-900 border-indigo-400';
            icon = 'fa-briefcase';
        } else if (remainder === 4) {
            status = 'FOLGA';
            subStatus = '1º Dia de Folga';
            color = 'bg-green-100 text-green-800 border-green-300';
            icon = 'fa-umbrella-beach';
        } else {
            status = 'FOLGA';
            subStatus = '2º Dia de Folga (Último)';
            color = 'bg-green-200 text-green-900 border-green-400';
            icon = 'fa-glass-cheers';
        }

        setResult({ status, subStatus, color, icon, days: diffDays, date: target.toLocaleDateString('pt-BR') });
    };

    return (
        <div className="p-4 space-y-6 max-w-md mx-auto">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-indigo-50">
                <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
                    <i className="fas fa-calculator text-indigo-600"></i> Projeção 3x2
                </h2>

                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-semibold text-gray-600 mb-1">Último dia da sua folga</label>
                        <input
                            type="date"
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                            value={refDate}
                            onChange={e => setRefDate(e.target.value)}
                        />
                        <p className="text-xs text-gray-400 mt-1">Dia zero do ciclo (o 2º dia da folga)</p>
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-gray-600 mb-1">Data Futura</label>
                        <input
                            type="date"
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                            value={targetDate}
                            onChange={e => setTargetDate(e.target.value)}
                        />
                    </div>

                    <Button onClick={calculate} className="w-full">
                        Calcular
                    </Button>
                </div>
            </div>

            {result && (
                <div className={`p-6 rounded-xl border-l-4 shadow-sm text-center animate-bounce-in ${result.color}`}>
                    <p className="text-sm font-medium opacity-75 mb-1">{result.date}</p>
                    <div className="text-4xl mb-2"><i className={`fas ${result.icon}`}></i></div>
                    <h3 className="text-3xl font-bold tracking-wider">{result.status}</h3>
                    <p className="text-lg font-semibold mt-1 opacity-90">{result.subStatus}</p>
                </div>
            )}

            <div className="text-center text-xs text-gray-400 mt-10">
                <p>Ciclo Padrão: 3 Dias Trabalho / 2 Dias Folga</p>
            </div>
        </div>
    );
};

// Sub-componente: Célula da Tabela
const ScheduleCell = ({ shift, onClick, isToday, isSelected, isChanged, isPendingSwap, isCurrentMonth }) => {
    const config = SHIFT_CONFIG[shift] || SHIFT_CONFIG['---'];

    let classes = `h-10 w-10 md:h-12 md:w-12 flex items-center justify-center font-bold text-sm rounded-md transition-all `;

    if (isCurrentMonth) {
        classes += config.color + ' ' + config.text;
        classes += isToday ? ' ring-2 ring-blue-500 ring-offset-1 ' : '';
        classes += isSelected ? ' ring-4 ring-indigo-500 z-20 scale-110 shadow-lg ' : '';
        classes += isChanged ? ' ring-2 ring-orange-400 z-10 ' : '';
        classes += isPendingSwap ? ' animate-pulse ring-2 ring-green-500 z-10 ' : '';
    } else {
        classes += ' grayscale-cell ';
        classes += isSelected ? ' ring-4 ring-gray-400 z-20 ' : '';
    }

    return (
        <div className="p-1 min-w-[3rem] md:min-w-[3.5rem]" onClick={onClick}>
            <div className={classes}>
                {shift}
            </div>
        </div>
    );
};

// Helper para status do dia
function getDayStatusArray(dateHeaders) {
    const dayStatus = [];
    let currentStatus = 'previous';
    for (let i = 0; i < dateHeaders.length; i++) {
        if (i > 0 && parseInt(dateHeaders[i]) < parseInt(dateHeaders[i - 1])) {
            currentStatus = currentStatus === 'previous' ? 'current' : 'next';
        }
        if (dateHeaders[i] === '1' && currentStatus === 'previous') {
            currentStatus = 'current';
        }
        dayStatus.push(currentStatus);
    }
    return dayStatus;
}

// Sub-componente: Tabela de Escala
const ScheduleTable = ({ schedule, pendingSwaps, onCellClick, selectedCell }) => {
    const { scheduleData, dateHeaders, monthName, year } = schedule;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const dayStatuses = getDayStatusArray(dateHeaders);
    const scrollContainerRef = React.useRef(null);

    const MONTH_MAP_IDX = { 'JANEIRO': 0, 'FEVEREIRO': 1, 'MARÇO': 2, 'ABRIL': 3, 'MAIO': 4, 'JUNHO': 5, 'JULHO': 6, 'AGOSTO': 7, 'SETEMBRO': 8, 'OUTUBRO': 9, 'NOVEMBRO': 10, 'DEZEMBRO': 11 };
    const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

    React.useEffect(() => {
        const timer = setTimeout(() => {
            const todayElement = document.getElementById('scroll-target-today');
            if (scrollContainerRef.current && todayElement) {
                const stickyOffset = 120;
                const scrollPos = todayElement.offsetLeft - stickyOffset;

                scrollContainerRef.current.scrollTo({
                    left: scrollPos > 0 ? scrollPos : 0,
                    behavior: 'smooth'
                });
            }
        }, 500);
        return () => clearTimeout(timer);
    }, [schedule.monthName]);

    const isTodayFunc = (dayStr, status) => {
        if (status !== 'current') return false;
        const d = parseInt(dayStr);
        const monthNames = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
        return d === today.getDate() && new Date().getMonth() === monthNames.indexOf(monthName.toUpperCase());
    };

    return (
        <div
            id="table-container"
            ref={scrollContainerRef}
            className="overflow-auto custom-scrollbar bg-white rounded-xl shadow-sm border border-gray-200 -mx-4 md:mx-0 relative"
        >
            <table className="w-full border-collapse">
                <thead>
                    <tr className="bg-gray-100 border-b border-gray-200">
                        <th className="p-3 text-left text-xs font-bold text-gray-500 uppercase tracking-wider sticky-col min-w-[120px]">Operador</th>
                        {dateHeaders.map((day, idx) => {
                            const status = dayStatuses[idx];
                            const isCurrent = status === 'current';
                            const isToday = isTodayFunc(day, status);

                            let targetYear = parseInt(year);
                            const monthIdx = MONTH_MAP_IDX[monthName.toUpperCase()];
                            let targetMonth = monthIdx;

                            if (status === 'previous') {
                                targetMonth = monthIdx - 1;
                                if (targetMonth < 0) { targetMonth = 11; targetYear--; }
                            } else if (status === 'next') {
                                targetMonth = monthIdx + 1;
                                if (targetMonth > 11) { targetMonth = 0; targetYear++; }
                            }

                            const dateObj = new Date(targetYear, targetMonth, parseInt(day));
                            const weekDay = WEEKDAYS[dateObj.getDay()];

                            return (
                                <th
                                    key={idx}
                                    id={isToday ? "scroll-target-today" : undefined}
                                    className={`p-2 text-center min-w-[3rem] ${isToday ? 'bg-blue-50' : ''}`}
                                >
                                    <div className="flex flex-col items-center justify-center">
                                        <div className={`text-xs font-bold leading-tight ${isCurrent ? (isToday ? 'text-blue-600' : 'text-gray-600') : 'text-gray-300'}`}>
                                            {day}
                                        </div>
                                        <div className={`text-[9px] uppercase leading-tight mt-0.5 ${isCurrent ? (isToday ? 'text-blue-500' : 'text-gray-400') : 'text-gray-200'}`}>
                                            {weekDay}
                                        </div>
                                    </div>
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                    {scheduleData.map((op, opIndex) => (
                        <tr key={opIndex} className="hover:bg-gray-50">
                            <td className="p-3 text-sm font-semibold text-gray-700 sticky-col whitespace-nowrap bg-white truncate max-w-[120px]">
                                {op.name}
                            </td>
                            {op.shifts.map((shift, dayIndex) => {
                                const pending = pendingSwaps.find(s =>
                                    (parseInt(s.initiator.opIndex) === opIndex && parseInt(s.initiator.dayIndex) === dayIndex) ||
                                    (parseInt(s.recipient.opIndex) === opIndex && parseInt(s.recipient.dayIndex) === dayIndex)
                                );

                                const isSelected = selectedCell && selectedCell.opIndex == opIndex && selectedCell.dayIndex == dayIndex;
                                const status = dayStatuses[dayIndex];
                                const isCurrentMonth = status === 'current';

                                return (
                                    <td key={dayIndex} className="p-0 text-center">
                                        <ScheduleCell
                                            shift={shift}
                                            isToday={isTodayFunc(dateHeaders[dayIndex], status)}
                                            isSelected={isSelected}
                                            isPendingSwap={!!pending}
                                            isCurrentMonth={isCurrentMonth}
                                            onClick={() => onCellClick(opIndex, dayIndex, op.name, shift, isCurrentMonth)}
                                        />
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

// --- App Principal ---

const App = () => {
    const { user, userData, loading, login, loginWithEmail, changePassword, logout } = useAuthUser();
    const [activeTab, setActiveTab] = React.useState('home');
    const [currentScheduleId, setCurrentScheduleId] = React.useState(null);
    const [schedule, setSchedule] = React.useState(null);
    const [schedulesList, setSchedulesList] = React.useState([]);
    const [pendingSwaps, setPendingSwaps] = React.useState([]);
    const [allUsers, setAllUsers] = React.useState([]);
    const [units, setUnits] = React.useState([]);

    // Configurações administrativas adicionais
    const [selectedUnitFilter, setSelectedUnitFilter] = React.useState('all');
    const [newUnitId, setNewUnitId] = React.useState('');
    const [newUnitName, setNewUnitName] = React.useState('');
    const [newUnitDescription, setNewUnitDescription] = React.useState('');
    const [newUnitAdminEmail, setNewUnitAdminEmail] = React.useState('');
    const [newUnitAdminPassword, setNewUnitAdminPassword] = React.useState('');
    const [userSelectionUnit, setUserSelectionUnit] = React.useState('');

    // Edição de Unidades
    const [editingUnit, setEditingUnit] = React.useState(null);
    const [editUnitName, setEditUnitName] = React.useState('');
    const [editUnitDescription, setEditUnitDescription] = React.useState('');
    const [editUnitAdminEmail, setEditUnitAdminEmail] = React.useState('');

    // Cadastro de Operadores pelo Admin de Unidade
    const [newOperatorName, setNewOperatorName] = React.useState('');
    const [newOperatorEmail, setNewOperatorEmail] = React.useState('');
    const [newOperatorPassword, setNewOperatorPassword] = React.useState('');

    // Alteração de senha
    const [myNewPassword, setMyNewPassword] = React.useState('');

    // Login local inputs
    const [loginEmail, setLoginEmail] = React.useState('');
    const [loginPassword, setLoginPassword] = React.useState('');

    // UI States
    const [isEditModalOpen, setEditModalOpen] = React.useState(false);
    const [selectedCell, setSelectedCell] = React.useState(null);
    const [swapMode, setSwapMode] = React.useState(false);
    const [swapSelection, setSwapSelection] = React.useState(null);
    const [toast, setToast] = React.useState(null);

    // --- Effects ---

    React.useEffect(() => {
        loadUnits();
    }, []);

    React.useEffect(() => {
        if (userData) {
            setSelectedUnitFilter(userData.unitId || 'dniz');
            loadSchedulesList();
        }
    }, [userData]);

    React.useEffect(() => {
        if (user && userData && (userData.isAdmin || userData.permissions?.isUnitAdmin)) {
            loadAllUsers();
        }
    }, [user, userData]);

    React.useEffect(() => {
        if (currentScheduleId) {
            loadSchedule(currentScheduleId);
            loadSwapRequests(currentScheduleId);
        } else {
            setSchedule(null);
        }
    }, [currentScheduleId]);

    // Auto-load current month
    React.useEffect(() => {
        if (schedulesList.length > 0 && !currentScheduleId) {
            const today = new Date();
            const monthNames = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];

            const monthStr = String(today.getMonth() + 1).padStart(2, '0');
            const nameStr = monthNames[today.getMonth()];

            const matchSuffix1 = `${today.getFullYear()}-${monthStr}-${nameStr}`;
            const matchSuffix2 = `${monthStr}-${today.getFullYear()}-${nameStr}`;

            const found = schedulesList.find(id => id.endsWith(matchSuffix1) || id.endsWith(matchSuffix2));
            if (found) {
                setCurrentScheduleId(found);
            } else {
                setCurrentScheduleId(schedulesList[schedulesList.length - 1]);
            }
        }
    }, [schedulesList]);

    // --- Logic Functions ---

    const showToast = (msg, type = 'success') => {
        setToast({ msg, type });
        setTimeout(() => setToast(null), 3000);
    };

    // Helper técnico para cadastrar contas na autenticação do Firebase sem deslogar a sessão ativa
    const registerFirebaseUser = async (email, password, displayName, unitId, isUnitAdmin) => {
        const tempAppName = 'tempApp_' + Date.now();
        const tempApp = initializeApp(firebaseConfig, tempAppName);
        const tempAuth = getAuth(tempApp);
        const tempDb = getFirestore(tempApp);
        try {
            const userCredential = await createUserWithEmailAndPassword(tempAuth, email, password);
            const newUid = userCredential.user.uid;

            // Salva na coleção de usuários do Firestore
            const newUserDoc = {
                uid: newUid,
                displayName: displayName,
                email: email.toLowerCase(),
                status: 'approved',
                unitId: unitId,
                isAdmin: false,
                permissions: isUnitAdmin ? {
                    canView: true,
                    canEdit: true,
                    canDelete: true,
                    canUpload: true,
                    isUnitAdmin: true
                } : {
                    canView: true,
                    canEdit: true,
                    canDelete: false,
                    canUpload: false,
                    isUnitAdmin: false
                }
            };
            await setDoc(doc(tempDb, `artifacts/${firebaseConfig.projectId}/users`, newUid), newUserDoc);
            await deleteApp(tempApp);
            return true;
        } catch (e) {
            console.error("Erro ao registrar no Firebase Auth", e);
            await deleteApp(tempApp);
            throw e;
        }
    };

    const loadUnits = async () => {
        try {
            const docSnap = await getDoc(doc(db, `artifacts/${firebaseConfig.projectId}/schedules`, 'config_units'));
            if (docSnap.exists()) {
                setUnits(docSnap.data().units || []);
            } else {
                const defaultUnit = { 
                    id: 'dniz', 
                    name: 'DNIZ', 
                    description: 'Unidade Principal (Original)', 
                    adminEmail: 'admin@example.com',
                    createdAt: new Date().toISOString() 
                };
                const initialConfig = {
                    isConfig: true,
                    units: [defaultUnit]
                };
                await setDoc(doc(db, `artifacts/${firebaseConfig.projectId}/schedules`, 'config_units'), initialConfig);
                setUnits([defaultUnit]);
            }
        } catch (e) {
            console.error("Erro ao carregar unidades", e);
        }
    };

    const loadSchedulesList = async () => {
        try {
            const snap = await getDocs(collection(db, `artifacts/${firebaseConfig.projectId}/schedules`));
            let docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));

            docs = docs.filter(d => d.id !== 'config_units');

            const userUnit = userData?.unitId || 'dniz';
            docs = docs.filter(d => (d.unitId || 'dniz') === userUnit);

            const ids = docs.map(d => d.id).sort();
            setSchedulesList(ids);
        } catch (e) {
            console.error("Erro ao carregar escalas", e);
        }
    };

    const loadSchedule = async (id) => {
        try {
            const docSnap = await getDoc(doc(db, `artifacts/${firebaseConfig.projectId}/schedules`, id));
            if (docSnap.exists()) {
                setSchedule(docSnap.data());
            }
        } catch (e) { console.error(e); }
    };

    const loadSwapRequests = async (scheduleId) => {
        try {
            const snap = await getDocs(collection(db, `artifacts/${firebaseConfig.projectId}/swapRequests`));
            const swaps = snap.docs.map(d => d.data()).filter(r => r.scheduleId === scheduleId);
            setPendingSwaps(swaps);
        } catch (e) { console.error(e); }
    };

    const loadAllUsers = async () => {
        try {
            const snap = await getDocs(collection(db, `artifacts/${firebaseConfig.projectId}/users`));
            const list = snap.docs.map(d => d.data());
            setAllUsers(list);
        } catch (e) { console.error(e); }
    };

    const handleRequestAccess = async (selectedUnitId) => {
        if (!selectedUnitId) return;
        try {
            const userRef = doc(db, `artifacts/${firebaseConfig.projectId}/users`, user.uid);
            const updatedData = {
                ...userData,
                unitId: selectedUnitId,
                status: 'pending',
                permissions: {
                    canView: true,
                    canEdit: true,
                    canDelete: false,
                    canUpload: false,
                    isUnitAdmin: false
                }
            };
            await setDoc(userRef, updatedData);
            setUserData(updatedData);
            showToast("Solicitação de acesso enviada!");
        } catch (e) {
            console.error(e);
            showToast("Erro ao solicitar acesso", "error");
        }
    };

    const handleCreateUnit = async (e) => {
        e.preventDefault();
        if (!newUnitId.trim() || !newUnitName.trim() || !newUnitAdminEmail.trim() || !newUnitAdminPassword.trim()) {
            showToast("Todos os campos do formulário são obrigatórios!", "error");
            return;
        }

        const cleanId = newUnitId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
        if (units.some(u => u.id === cleanId)) {
            showToast("Uma unidade com este ID já existe!", "error");
            return;
        }

        try {
            // 1. Cadastra o Administrador no Firebase Auth e salva seu perfil no Firestore
            await registerFirebaseUser(
                newUnitAdminEmail.trim(),
                newUnitAdminPassword.trim(),
                `Admin ${newUnitName.trim()}`,
                cleanId,
                true // isUnitAdmin
            );

            // 2. Registra a unidade local no documento central
            const newUnit = {
                id: cleanId,
                name: newUnitName.trim(),
                description: newUnitDescription.trim(),
                adminEmail: newUnitAdminEmail.trim().toLowerCase(),
                createdAt: new Date().toISOString()
            };
            const updatedUnits = [...units, newUnit];

            await setDoc(doc(db, `artifacts/${firebaseConfig.projectId}/schedules`, 'config_units'), {
                isConfig: true,
                units: updatedUnits
            });

            showToast("Unidade e Administrador criados com sucesso!");
            setNewUnitId('');
            setNewUnitName('');
            setNewUnitDescription('');
            setNewUnitAdminEmail('');
            setNewUnitAdminPassword('');
            setUnits(updatedUnits);
            loadAllUsers();
        } catch (e) {
            console.error(e);
            showToast("Erro ao criar unidade/admin: " + e.message, "error");
        }
    };

    const handleDeleteUnit = async (unitId) => {
        if (unitId === 'dniz') {
            showToast("A unidade principal DNIZ não pode ser excluída!", "error");
            return;
        }
        if (!confirm(`Tem certeza que deseja excluir permanentemente a unidade "${unitId}"? Isso removerá o vínculo, mas não apagará as escalas do histórico.`)) return;

        try {
            const updatedUnits = units.filter(u => u.id !== unitId);
            await setDoc(doc(db, `artifacts/${firebaseConfig.projectId}/schedules`, 'config_units'), {
                isConfig: true,
                units: updatedUnits
            });
            setUnits(updatedUnits);
            showToast("Unidade excluída com sucesso!");
        } catch (e) {
            console.error(e);
            showToast("Erro ao excluir unidade", "error");
        }
    };

    const handleSendPasswordReset = async (email) => {
        if (!email) return;
        if (!confirm(`Deseja enviar um e-mail de redefinição de senha para ${email}?`)) return;
        try {
            await sendPasswordResetEmail(auth, email);
            showToast("E-mail de redefinição de senha enviado!");
        } catch (e) {
            console.error(e);
            showToast("Erro ao enviar e-mail de redefinição: " + e.message, "error");
        }
    };

    const startEditingUnit = (unit) => {
        setEditingUnit(unit);
        setEditUnitName(unit.name);
        setEditUnitDescription(unit.description || '');
        setEditUnitAdminEmail(unit.adminEmail || '');
    };

    const saveUnitEdit = async () => {
        if (!editingUnit) return;
        if (!editUnitName.trim() || !editUnitAdminEmail.trim()) {
            showToast("Nome e E-mail do Administrador são obrigatórios!", "error");
            return;
        }

        try {
            const updatedUnits = units.map(u => {
                if (u.id === editingUnit.id) {
                    return {
                        ...u,
                        name: editUnitName.trim(),
                        description: editUnitDescription.trim(),
                        adminEmail: editUnitAdminEmail.trim().toLowerCase()
                    };
                }
                return u;
            });

            await setDoc(doc(db, `artifacts/${firebaseConfig.projectId}/schedules`, 'config_units'), {
                isConfig: true,
                units: updatedUnits
            });

            setUnits(updatedUnits);
            setEditingUnit(null);
            showToast("Unidade atualizada com sucesso!");
        } catch (e) {
            console.error(e);
            showToast("Erro ao atualizar unidade", "error");
        }
    };

    const handleCreateOperator = async (e) => {
        e.preventDefault();
        if (!newOperatorName.trim() || !newOperatorEmail.trim() || !newOperatorPassword.trim()) {
            showToast("Nome, E-mail e Senha são obrigatórios!", "error");
            return;
        }

        const targetUnit = userData.unitId || 'dniz';

        try {
            await registerFirebaseUser(
                newOperatorEmail.trim(),
                newOperatorPassword.trim(),
                newOperatorName.trim(),
                targetUnit,
                false // isUnitAdmin
            );

            showToast("Operador cadastrado com sucesso!");
            setNewOperatorName('');
            setNewOperatorEmail('');
            setNewOperatorPassword('');
            loadAllUsers();
        } catch (e) {
            console.error(e);
            showToast("Erro ao cadastrar operador: " + e.message, "error");
        }
    };

    const handlePasswordChangeSubmit = async (e) => {
        e.preventDefault();
        if (!myNewPassword.trim() || myNewPassword.trim().length < 6) {
            showToast("A senha precisa ter no mínimo 6 caracteres!", "error");
            return;
        }

        const success = await changePassword(myNewPassword.trim());
        if (success) {
            showToast("Senha alterada com sucesso!");
            setMyNewPassword('');
        }
    };

    const handleUpdateUserPermission = async (uid, field, value) => {
        try {
            const userRef = doc(db, `artifacts/${firebaseConfig.projectId}/users`, uid);
            const userToUpdate = allUsers.find(u => u.uid === uid);
            if (!userToUpdate) return;

            let updatedUser = { ...userToUpdate };

            if (field === 'isAdmin') {
                updatedUser.isAdmin = value;
            } else if (field === 'unitId') {
                updatedUser.unitId = value;
            } else if (field === 'status') {
                updatedUser.status = value;
            } else {
                updatedUser.permissions = {
                    ...updatedUser.permissions,
                    [field]: value
                };
            }

            await setDoc(userRef, updatedUser);
            showToast("Dados do usuário atualizados!");
            loadAllUsers();
        } catch (e) {
            console.error(e);
            showToast("Erro ao atualizar usuário", "error");
        }
    };

    const handleDeleteUser = async (uid) => {
        if (!confirm("Tem certeza que deseja excluir permanentemente este usuário?")) return;
        try {
            await deleteDoc(doc(db, `artifacts/${firebaseConfig.projectId}/users`, uid));
            showToast("Usuário excluído!");
            loadAllUsers();
        } catch (e) {
            console.error(e);
            showToast("Erro ao excluir usuário", "error");
        }
    };

    const handleDeleteSchedule = async () => {
        if (!currentScheduleId) return;
        if (!confirm(`Tem certeza que deseja DELETAR PERMANENTEMENTE a escala ${currentScheduleId}?`)) return;

        try {
            await deleteDoc(doc(db, `artifacts/${firebaseConfig.projectId}/schedules`, currentScheduleId));
            showToast("Escala deletada com sucesso!");
            setSchedule(null);
            setCurrentScheduleId(null);
            await loadSchedulesList();
        } catch (error) {
            showToast("Erro ao deletar escala", "error");
            console.error(error);
        }
    };

    const handleDownloadCSV = () => {
        if (!schedule) {
            showToast("Nenhuma escala carregada para baixar", "error");
            return;
        }

        try {
            let lines = [];
            lines.push(`${schedule.monthName};;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;`);
            lines.push(";;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;");
            lines.push(";;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;");
            lines.push(`${schedule.year};;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;`);

            for (let i = 4; i < 11; i++) {
                lines.push(";;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;");
            }

            lines.push(";" + schedule.dateHeaders.join(";"));

            schedule.scheduleData.forEach(op => {
                lines.push(`"${op.name}";${op.shifts.join(";")}`);
            });

            const csvContent = lines.join("\r\n");
            const blob = new Blob(["\ufeff" + csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);

            const link = document.createElement("a");
            link.setAttribute("href", url);
            link.setAttribute("download", `Escala_${schedule.monthName}_${schedule.year}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            showToast("Download iniciado!");
        } catch (e) {
            console.error(e);
            showToast("Erro ao gerar CSV", "error");
        }
    };

    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
            const lines = event.target.result.split(/\r\n?|\n/);
            let scheduleData = [], dateHeaders = [], monthName = '', year = '', DATE_ROW = -1, DATA_START = -1;

            for (let i = 10; i < lines.length; i++) {
                const parts = lines[i].split(';');
                if (parts[0].trim() === '' && parts.length > 15 && !isNaN(parseInt(parts[1]?.trim(), 10))) {
                    DATE_ROW = i; DATA_START = i + 1; break
                }
            }
            if (DATE_ROW === -1) { showToast('Formato CSV inválido (Data Row não encontrada)', 'error'); return; }

            try {
                const mLine = lines[0].split(';')[0].trim();
                if (mLine.length > 2) {
                    monthName = mLine.charAt(0).toUpperCase() + mLine.slice(1).toLowerCase();
                } else {
                    for (let r = 0; r < 5; r++) {
                        const check = lines[r].split(';')[0].trim();
                        if (check.length > 3 && isNaN(check)) {
                            monthName = check.charAt(0).toUpperCase() + check.slice(1).toLowerCase();
                            break;
                        }
                    }
                }
                const l3 = lines[3] ? lines[3].split(';')[0].trim() : '';
                year = l3.match(/^20\d{2}$/) ? l3 : new Date().getFullYear();
            } catch (e) { }

            const rawHeaders = lines[DATE_ROW].split(';');
            dateHeaders = [];

            for (let i = 1; i < rawHeaders.length; i++) {
                let val = rawHeaders[i].trim().replace(/"/g, '');
                if (val === '') {
                    const prev = dateHeaders[dateHeaders.length - 1];
                    if (prev === '30') val = '31';
                }
                if (val && !isNaN(val)) {
                    dateHeaders.push(val);
                } else if (val === '' && dateHeaders.length > 0) {
                    break;
                }
            }

            for (let i = DATA_START; i < lines.length; i++) {
                const line = lines[i].trim();
                if (!line) continue;
                const parts = line.split(';');
                const operatorName = parts[0].trim().replace(/"/g, '');

                if (operatorName.length > 2 && isNaN(operatorName) && operatorName !== 'PNA' && !operatorName.includes('LEGENDA')) {
                    const shifts = parts.slice(1, dateHeaders.length + 1).map(s => {
                        const cs = s.trim().replace(/"/g, '');
                        return SHIFT_CONFIG[cs] ? cs : '---';
                    });
                    if (shifts.length === dateHeaders.length) scheduleData.push({ name: operatorName, shifts });
                }
            }

            const MONTH_MAP = { 'JANEIRO': '01', 'FEVEREIRO': '02', 'MARÇO': '03', 'ABRIL': '04', 'MAIO': '05', 'JUNHO': '06', 'JULHO': '07', 'AGOSTO': '08', 'SETEMBRO': '09', 'OUTUBRO': '10', 'NOVEMBRO': '11', 'DEZEMBRO': '12' };
            const mCode = MONTH_MAP[monthName.toUpperCase()] || '01';

            const docUnitId = userData.isAdmin ? (selectedUnitFilter === 'all' ? 'dniz' : selectedUnitFilter) : (userData.unitId || 'dniz');
            const newId = `${docUnitId}_${year}-${mCode}-${monthName.toUpperCase()}`;

            const newSchedule = { 
                scheduleData, 
                dateHeaders, 
                monthName: monthName.toUpperCase(), 
                year: String(year), 
                originalCsvLines: lines,
                unitId: docUnitId
            };

            await setDoc(doc(db, `artifacts/${firebaseConfig.projectId}/schedules`, newId), newSchedule);
            showToast('Escala carregada com sucesso!');
            await loadSchedulesList();
            setCurrentScheduleId(newId);
            setActiveTab('home');
        };
        reader.readAsText(file, 'ISO-8859-1');
    };

    const handleCellClick = (opIndex, dayIndex, opName, shift, isCurrentMonth) => {
        if (!user || userData?.status !== 'approved') {
            showToast("Faça login para realizar ações.", "error");
            return;
        }

        if (!isCurrentMonth) return;

        const isMe = userData.displayName?.toLowerCase().includes(opName.toLowerCase());
        const canEditOwn = userData.permissions?.canEdit;
        const isUnitAdminForUser = userData.permissions?.isUnitAdmin && (userData.unitId === (schedule.unitId || 'dniz'));
        const canEditAll = (userData.isAdmin && (schedule.unitId || 'dniz') === 'dniz') || isUnitAdminForUser;

        if (swapMode) {
            if (!swapSelection) {
                if (!canEditAll && !isMe) {
                    showToast("Você só pode iniciar trocas do seu próprio turno", "error");
                    return;
                }
                setSwapSelection({ opIndex, dayIndex, opName, shift });
                showToast("Selecione o destino da troca");
            } else {
                if (swapSelection.opIndex === opIndex && swapSelection.dayIndex === dayIndex) {
                    setSwapSelection(null);
                    return;
                }
                const requestData = {
                    id: `${currentScheduleId}_${Date.now()}`,
                    scheduleId: currentScheduleId,
                    unitId: schedule.unitId || 'dniz',
                    initiator: swapSelection,
                    recipient: { opIndex, dayIndex, opName, shift },
                    status: 'pending',
                    timestamp: new Date().toISOString()
                };
                setDoc(doc(db, `artifacts/${firebaseConfig.projectId}/swapRequests`, requestData.id), requestData)
                    .then(() => {
                        showToast("Solicitação de troca enviada!");
                        setSwapMode(false);
                        setSwapSelection(null);
                        loadSwapRequests(currentScheduleId);
                    });
            }
        } else {
            if (canEditAll || (isMe && canEditOwn)) {
                setSelectedCell({ opIndex, dayIndex, opName, shift });
                setEditModalOpen(true);
            } else {
                showToast("Você não tem permissão para editar este turno", "error");
            }
        }
    };

    const saveShiftChange = async (newShift) => {
        if (!selectedCell || !schedule) return;
        const newData = [...schedule.scheduleData];
        newData[selectedCell.opIndex].shifts[selectedCell.dayIndex] = newShift;

        try {
            await updateDoc(doc(db, `artifacts/${firebaseConfig.projectId}/schedules`, currentScheduleId), {
                scheduleData: newData,
                lastUpdated: new Date().toISOString()
            });
            setSchedule({ ...schedule, scheduleData: newData });
            setEditModalOpen(false);
            showToast("Turno atualizado!");
        } catch (e) {
            showToast("Erro ao salvar", "error");
        }
    };

    const toggleSwapMode = () => {
        if (!user || userData?.status !== 'approved') {
            showToast("Faça login para realizar trocas.", "error");
            return;
        }
        setSwapMode(!swapMode);
        setSwapSelection(null);
    };

    // --- Renders ---

    if (loading) return <div className="min-h-screen flex items-center justify-center"><i className="fas fa-spinner fa-spin text-4xl text-indigo-600"></i></div>;

    // Login Screen supporting both Google and Email/Password
    if (!user) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-indigo-900 via-indigo-950 to-slate-900 p-6 text-center text-white">
                <div className="bg-white/10 backdrop-blur-md p-8 rounded-2xl shadow-2xl border border-white/20 max-w-sm w-full animate-fade-in text-left">
                    <div className="bg-indigo-600 text-white w-16 h-16 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-6 shadow-lg shadow-indigo-500/30 animate-pulse">
                        <i className="fas fa-layer-group"></i>
                    </div>
                    <h1 className="text-3xl font-extrabold tracking-tight text-center mb-6">Escala Operacional</h1>

                    {/* Email/Password Sign-In Form */}
                    <form onSubmit={(e) => { e.preventDefault(); loginWithEmail(loginEmail, loginPassword); }} className="space-y-4 mb-6">
                        <div>
                            <label className="block text-xs font-bold text-gray-300 mb-1 uppercase tracking-wider">E-mail</label>
                            <input
                                type="email"
                                placeholder="nome@email.com"
                                value={loginEmail}
                                onChange={e => setLoginEmail(e.target.value)}
                                className="w-full h-12 px-4 border border-white/20 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 bg-white/5 text-white placeholder-gray-400"
                                required
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-300 mb-1 uppercase tracking-wider">Senha</label>
                            <input
                                type="password"
                                placeholder="Sua senha"
                                value={loginPassword}
                                onChange={e => setLoginPassword(e.target.value)}
                                className="w-full h-12 px-4 border border-white/20 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 bg-white/5 text-white placeholder-gray-400"
                                required
                            />
                        </div>
                        <Button type="submit" className="w-full h-12 font-bold text-base">
                            Entrar
                        </Button>
                    </form>

                    <div className="relative flex py-2 items-center">
                        <div className="flex-grow border-t border-white/10"></div>
                        <span className="flex-shrink mx-4 text-gray-400 text-xs uppercase">ou acessar com</span>
                        <div className="flex-grow border-t border-white/10"></div>
                    </div>

                    <button
                        onClick={login}
                        className="w-full h-12 bg-white text-gray-800 font-bold rounded-xl flex items-center justify-center gap-3 shadow-md hover:bg-gray-50 active:scale-95 transition-all text-sm mt-4"
                    >
                        <i className="fab fa-google text-red-500 text-lg"></i>
                        Google Login
                    </button>
                </div>
            </div>
        );
    }

    if (user && !userData?.unitId) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-6 text-center">
                <div className="bg-white p-8 rounded-2xl shadow-xl border border-gray-100 max-sm w-full">
                    <div className="bg-orange-100 text-orange-600 w-16 h-16 rounded-full flex items-center justify-center text-2xl mx-auto mb-6">
                        <i className="fas fa-map-marker-alt"></i>
                    </div>
                    <h2 className="text-2xl font-bold text-gray-800 mb-2">Selecione sua Unidade</h2>
                    <p className="text-gray-500 text-xs mb-6">Para prosseguir, escolha a unidade operacional a qual você pertence.</p>

                    <div className="mb-6 text-left">
                        <Select
                            label="Unidade Operacional"
                            value={userSelectionUnit}
                            onChange={(e) => setUserSelectionUnit(e.target.value)}
                            options={[
                                { value: '', label: 'Selecione uma unidade...' },
                                ...units.map(u => ({ value: u.id, label: u.name }))
                            ]}
                        />
                    </div>

                    <div className="flex flex-col gap-3">
                        <Button
                            onClick={() => handleRequestAccess(userSelectionUnit)}
                            className="w-full"
                            disabled={!userSelectionUnit}
                        >
                            Solicitar Acesso
                        </Button>
                        <Button onClick={logout} variant="secondary" className="w-full">
                            Sair
                        </Button>
                    </div>
                </div>
            </div>
        );
    }

    if (user && userData?.status === 'pending') {
        const userUnitName = units.find(u => u.id === userData.unitId)?.name || userData.unitId;
        return (
            <div className="min-h-screen flex flex-col items-center justify-center bg-orange-50 p-6 text-center">
                <div className="bg-white p-8 rounded-2xl shadow-xl border border-orange-100 max-sm w-full">
                    <div className="text-5xl text-orange-400 mb-6 flex justify-center">
                        <i className="fas fa-clock animate-pulse"></i>
                    </div>
                    <h2 className="text-2xl font-bold text-gray-800 mb-2">Aguardando Aprovação</h2>
                    <p className="text-gray-600 text-sm mb-4">
                        Seu cadastro para a unidade <strong className="text-indigo-600">{userUnitName}</strong> foi recebido.
                    </p>
                    <p className="text-gray-500 text-xs mb-8">
                        Aguarde a liberação do administrador da sua unidade.
                    </p>
                    <Button onClick={logout} variant="secondary" className="w-full">Sair</Button>
                </div>
            </div>
        );
    }

    if (userData && !userData.isAdmin && !userData.permissions?.canView) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center bg-red-50 p-6 text-center">
                <div className="bg-white p-8 rounded-2xl shadow-xl border border-red-100 max-sm w-full">
                    <div className="text-5xl text-red-500 mb-6 flex justify-center">
                        <i className="fas fa-exclamation-triangle animate-bounce"></i>
                    </div>
                    <h2 className="text-2xl font-bold text-gray-800 mb-2">Acesso Restrito</h2>
                    <p className="text-gray-600 text-sm mb-8">
                        Você não tem permissão para visualizar as escalas deste sistema. Entre em contato com seu administrador.
                    </p>
                    <Button onClick={logout} variant="secondary" className="w-full">Sair</Button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen pb-24 text-left">
            <OfflineStatus />
            <header className="bg-white shadow-sm px-4 py-3 flex justify-between items-center sticky top-0 z-40">
                <div className="flex items-center gap-2">
                    <div className="bg-indigo-600 text-white p-2 rounded-lg">
                        <i className="fas fa-layer-group"></i>
                    </div>
                    <div>
                        <h1 className="font-bold text-gray-800 leading-tight">
                            {userData?.unitId ? `Escala ${units.find(u => u.id === userData.unitId)?.name || userData.unitId}` : 'Escala Operacional'}
                        </h1>
                        <p className="text-xs text-gray-500">
                            {schedule ? `${schedule.monthName} ${schedule.year}` : 'Nenhuma escala selecionada'}
                        </p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <button onClick={logout} className="w-10 h-10 flex items-center justify-center bg-red-50 rounded-full text-red-500 hover:bg-red-100">
                        <i className="fas fa-sign-out-alt"></i>
                    </button>
                </div>
            </header>

            <main className="p-4 fade-in">
                {activeTab === 'home' && (
                    <>
                        <div className="mb-4 space-y-3 bg-white p-4 rounded-xl shadow-sm border border-gray-100">
                            <Select
                                label="Selecionar Escala (Mês)"
                                options={schedulesList.length > 0 ? schedulesList.map(id => ({ value: id, label: id })) : [{ value: '', label: 'Nenhuma escala disponível' }]}
                                value={currentScheduleId || ''}
                                onChange={(e) => setCurrentScheduleId(e.target.value)}
                            />
                        </div>

                        {schedule ? (
                            <>
                                <div className="flex gap-2 mb-4">
                                    <Button
                                        className="flex-1 text-sm"
                                        variant={swapMode ? 'danger' : 'primary'}
                                        onClick={toggleSwapMode}
                                    >
                                        <i className={`fas ${swapMode ? 'fa-times' : 'fa-exchange-alt'} mr-2`}></i>
                                        {swapMode ? 'Cancelar Troca' : 'Trocar Turnos'}
                                    </Button>
                                </div>
                                {swapMode && <div className="bg-yellow-100 text-yellow-800 p-2 rounded mb-4 text-xs text-center font-medium">Toque no turno de origem (seu próprio turno), depois no destino (apenas mês atual).</div>}

                                {pendingSwaps.length > 0 && (
                                    <div className="mb-6 space-y-2">
                                        <h3 className="font-bold text-gray-700 text-sm">Trocas Pendentes</h3>
                                        {pendingSwaps.map(req => {
                                            const isMe = userData?.displayName?.toLowerCase().includes(req.recipient.opName.toLowerCase());
                                            const isUnitAdmin = userData?.permissions?.isUnitAdmin && (userData.unitId === (req.unitId || 'dniz'));
                                            const canManage = isMe || userData?.isAdmin || isUnitAdmin;

                                            if (!canManage) return null;

                                            return (
                                                <div key={req.id} className="bg-white p-3 rounded-lg shadow-sm border-l-4 border-blue-500 text-sm">
                                                    <p className="mb-2">
                                                        <span className="font-bold">{req.initiator.opName}</span> ({req.indigo.shift}) <i className="fas fa-arrow-right text-gray-400 mx-1"></i> <span className="font-bold">{req.recipient.opName}</span> ({req.recipient.shift})
                                                    </p>
                                                    <div className="flex gap-2 mt-2">
                                                        <button onClick={async () => {
                                                            const newData = [...schedule.scheduleData];
                                                            const i = req.initiator, r = req.recipient;
                                                            newData[i.opIndex].shifts[i.dayIndex] = r.shift;
                                                            newData[r.opIndex].shifts[r.dayIndex] = i.shift;
                                                            await updateDoc(doc(db, `artifacts/${firebaseConfig.projectId}/schedules`, currentScheduleId), { scheduleData: newData });
                                                            await deleteDoc(doc(db, `artifacts/${firebaseConfig.projectId}/swapRequests`, req.id));
                                                            setSchedule({ ...schedule, scheduleData: newData });
                                                            loadSwapRequests(currentScheduleId);
                                                            showToast("Troca aceita!");
                                                        }} className="bg-green-100 text-green-700 px-3 py-1 rounded text-xs font-bold">Aceitar</button>

                                                        <button onClick={async () => {
                                                            await deleteDoc(doc(db, `artifacts/${firebaseConfig.projectId}/swapRequests`, req.id));
                                                            loadSwapRequests(currentScheduleId);
                                                            showToast("Recusada");
                                                        }} className="bg-red-100 text-red-700 px-3 py-1 rounded text-xs font-bold">Recusar</button>
                                                    </div>
                                                </div>
                                            )
                                        })}
                                    </div>
                                )}

                                <ScheduleTable
                                    schedule={schedule}
                                    pendingSwaps={pendingSwaps}
                                    onCellClick={handleCellClick}
                                    selectedCell={swapSelection || selectedCell}
                                />
                            </>
                        ) : (
                            <div className="text-center py-10 text-gray-500">
                                <i className="fas fa-folder-open text-4xl mb-2 text-gray-300"></i>
                                <p>Nenhuma escala carregada ou selecionada.</p>
                            </div>
                        )}
                    </>
                )}

                {activeTab === 'stats' && schedule && (
                    <div className="space-y-4">
                        <h2 className="text-xl font-bold text-gray-800">Estatísticas</h2>
                        {schedule.scheduleData.map((op, idx) => {
                            const statuses = getDayStatusArray(schedule.dateHeaders);
                            const hours = op.shifts.reduce((acc, s, i) => {
                                if (statuses[i] !== 'current') return acc;
                                return acc + (SHIFT_CONFIG[s]?.hours || 0);
                            }, 0);

                            return (
                                <div key={idx} className="bg-white p-4 rounded-lg shadow-sm flex justify-between items-center">
                                    <span className="font-medium text-gray-700">{op.name}</span>
                                    <span className="text-lg font-bold text-indigo-600">{hours}h</span>
                                </div>
                            )
                        })}
                    </div>
                )}

                {activeTab === 'projection' && (
                    <ProjectionScreen user={user} userData={userData} schedule={schedule} />
                )}

                {activeTab === 'admin' && (userData?.isAdmin || userData?.permissions?.isUnitAdmin) && (
                    <div className="space-y-6">
                        
                        {/* SEÇÃO MASTER WILKSON (Apenas Unidades e Relação de Admins) */}
                        {userData.isAdmin && (
                            <>
                                <div className="bg-white p-5 rounded-xl shadow-sm border border-indigo-100">
                                    <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
                                        <i className="fas fa-map-marker-alt text-indigo-600"></i> Cadastrar Nova Unidade e Administrador
                                    </h3>
                                    <form onSubmit={handleCreateUnit} className="space-y-3">
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 mb-1">ID Único (ex: sbsp)</label>
                                                <input
                                                    type="text"
                                                    placeholder="sbsp"
                                                    className="w-full h-11 px-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                                                    value={newUnitId}
                                                    onChange={e => setNewUnitId(e.target.value)}
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 mb-1">Nome da Unidade</label>
                                                <input
                                                    type="text"
                                                    placeholder="SBSP - São Paulo"
                                                    className="w-full h-11 px-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                                                    value={newUnitName}
                                                    onChange={e => setNewUnitName(e.target.value)}
                                                />
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 mb-1">E-mail do Administrador</label>
                                                <input
                                                    type="email"
                                                    placeholder="admin@sbsp.com"
                                                    className="w-full h-11 px-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                                                    value={newUnitAdminEmail}
                                                    onChange={e => setNewUnitAdminEmail(e.target.value)}
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 mb-1">Senha do Administrador</label>
                                                <input
                                                    type="text"
                                                    placeholder="Definir senha inicial"
                                                    className="w-full h-11 px-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                                                    value={newUnitAdminPassword}
                                                    onChange={e => setNewUnitAdminPassword(e.target.value)}
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 mb-1">Descrição (Opcional)</label>
                                            <input
                                                type="text"
                                                placeholder="Descrição opcional..."
                                                className="w-full h-11 px-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                                                value={newUnitDescription}
                                                onChange={e => setNewUnitDescription(e.target.value)}
                                            />
                                        </div>
                                        <Button type="submit" className="w-full h-11 text-sm bg-indigo-600 hover:bg-indigo-700">
                                            Criar Unidade e Cadastrar Administrador
                                        </Button>
                                    </form>
                                </div>

                                <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
                                    <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
                                        <i className="fas fa-list text-indigo-600"></i> Relação de Unidades e Administradores
                                    </h3>
                                    <div className="overflow-x-auto">
                                        <table className="w-full border-collapse text-left text-xs">
                                            <thead>
                                                <tr className="bg-gray-100 text-gray-500 font-bold border-b">
                                                    <th className="p-3">Unidade ID</th>
                                                    <th className="p-3">Nome da Unidade</th>
                                                    <th className="p-3">Administrador</th>
                                                    <th className="p-3 text-center">Ações</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y text-gray-700">
                                                {units.map(u => (
                                                    <tr key={u.id} className="hover:bg-gray-50">
                                                        <td className="p-3 font-semibold">{u.id}</td>
                                                        <td className="p-3">{u.name}</td>
                                                        <td className="p-3 font-mono text-indigo-600">{u.adminEmail || 'Não definido'}</td>
                                                        <td className="p-3 text-center flex items-center justify-center gap-2">
                                                            <button
                                                                onClick={() => startEditingUnit(u)}
                                                                className="px-2 py-1 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 rounded text-xs font-bold transition-all"
                                                                title="Editar dados da unidade"
                                                            >
                                                                <i className="fas fa-edit mr-1"></i>Editar
                                                            </button>
                                                            {u.adminEmail && (
                                                                <button
                                                                    onClick={() => handleSendPasswordReset(u.adminEmail)}
                                                                    className="px-2 py-1 bg-orange-50 text-orange-600 hover:bg-orange-100 rounded text-xs font-bold transition-all"
                                                                    title="Enviar e-mail para redefinir senha"
                                                                >
                                                                    <i className="fas fa-key mr-1"></i>Senha
                                                                </button>
                                                            )}
                                                            {u.id !== 'dniz' && (
                                                                <button
                                                                    onClick={() => handleDeleteUnit(u.id)}
                                                                    className="px-2 py-1 bg-red-50 text-red-600 hover:bg-red-100 rounded text-xs font-bold transition-all"
                                                                    title="Deletar unidade"
                                                                >
                                                                    <i className="fas fa-trash-alt mr-1"></i>Deletar
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </>
                        )}

                        {/* SEÇÃO ADMIN DE LOCALIDADE (Upload de Escala e Cadastro de Operadores) */}
                        {!userData.isAdmin && userData.permissions?.isUnitAdmin && (
                            <>
                                <div className="bg-white p-5 rounded-xl shadow-sm border border-indigo-100">
                                    <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
                                        <i className="fas fa-cog text-indigo-600"></i> Gerenciamento de Escalas (Sua Unidade)
                                    </h3>
                                    <div className="space-y-3">
                                        <label className="block">
                                            <span className="text-sm font-semibold text-gray-600 mb-1 block">Carregar Nova Escala (CSV)</span>
                                            <div className="flex items-center justify-center w-full">
                                                <label className="flex flex-col items-center justify-center w-full h-28 border-2 border-gray-300 border-dashed rounded-lg cursor-pointer bg-gray-50 hover:bg-gray-100">
                                                    <div className="flex flex-col items-center justify-center pt-4 pb-4">
                                                        <i className="fas fa-cloud-upload-alt text-2xl text-gray-400 mb-1"></i>
                                                        <p className="text-xs text-gray-500"><span className="font-semibold">Clique para enviar</span></p>
                                                    </div>
                                                    <input type="file" className="hidden" accept=".csv" onChange={handleFileUpload} />
                                                </label>
                                            </div>
                                        </label>

                                        {currentScheduleId && (
                                            <div className="pt-2">
                                                <Button
                                                    onClick={handleDownloadCSV}
                                                    variant="secondary"
                                                    className="w-full mb-2 h-10 text-xs"
                                                >
                                                    <i className="fas fa-download mr-2"></i> Baixar CSV Atual
                                                </Button>
                                                {userData.permissions?.canDelete && (
                                                    <Button
                                                        onClick={handleDeleteSchedule}
                                                        variant="danger"
                                                        className="w-full h-10 text-xs"
                                                    >
                                                        <i className="fas fa-trash mr-2"></i> Deletar Escala Atual
                                                    </Button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="bg-white p-5 rounded-xl shadow-sm border border-indigo-50">
                                    <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
                                        <i className="fas fa-user-plus text-indigo-600"></i> Cadastrar Operador (E-mail e Senha)
                                    </h3>
                                    <form onSubmit={handleCreateOperator} className="space-y-3">
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 mb-1">Nome Completo do Operador</label>
                                            <input
                                                type="text"
                                                placeholder="ex: João Silva"
                                                className="w-full h-11 px-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                                                value={newOperatorName}
                                                onChange={e => setNewOperatorName(e.target.value)}
                                                required
                                            />
                                        </div>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 mb-1">E-mail</label>
                                                <input
                                                    type="email"
                                                    placeholder="joao@gmail.com"
                                                    className="w-full h-11 px-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                                                    value={newOperatorEmail}
                                                    onChange={e => setNewOperatorEmail(e.target.value)}
                                                    required
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 mb-1">Senha de Acesso</label>
                                                <input
                                                    type="text"
                                                    placeholder="Definir senha inicial"
                                                    className="w-full h-11 px-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                                                    value={newOperatorPassword}
                                                    onChange={e => setNewOperatorPassword(e.target.value)}
                                                    required
                                                />
                                            </div>
                                        </div>
                                        <Button type="submit" className="w-full h-11 text-sm bg-indigo-600 hover:bg-indigo-700">
                                            Cadastrar Operador
                                        </Button>
                                    </form>
                                </div>
                            </>
                        )}

                        {/* GERENCIAMENTO DE OPERADORES LOCAIS DA UNIDADE (Visível para admin local ou master admin para gerenciar DNIZ) */}
                        {((!userData.isAdmin && userData.permissions?.isUnitAdmin) || userData.isAdmin) && (
                            <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
                                <div className="flex justify-between items-center mb-3">
                                    <h3 className="font-bold text-gray-800 flex items-center gap-2">
                                        <i className="fas fa-users-cog text-orange-500"></i> {userData.isAdmin ? 'Gerenciar Operadores DNIZ' : 'Gerenciar Operadores e Permissões'}
                                    </h3>
                                </div>

                                <div className="space-y-4">
                                    {allUsers
                                        .filter(u => {
                                            if (userData.isAdmin) {
                                                // Wilkson (Global Admin) só vê/gerencia usuários da unidade DNIZ
                                                return u.unitId === 'dniz' && !u.isAdmin;
                                            }
                                            // Admins de unidade só veem e editam os usuários de sua unidade (que não sejam master admins)
                                            return u.unitId === userData.unitId && !u.isAdmin;
                                        })
                                        .map(u => {
                                            const userUnit = units.find(unit => unit.id === u.unitId);
                                            const isPending = u.status === 'pending';

                                            return (
                                                <div key={u.uid} className="border border-gray-100 rounded-xl p-4 bg-gray-50/50 space-y-3">
                                                    <div className="flex justify-between items-start">
                                                        <div>
                                                            <p className="font-bold text-sm text-gray-700">{u.displayName}</p>
                                                            <p className="text-xs text-gray-500 mb-1">{u.email}</p>
                                                            <div className="flex gap-2 flex-wrap items-center">
                                                                <span className={`inline-block text-[10px] px-2 py-0.5 rounded font-bold ${
                                                                    isPending ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'
                                                                }`}>
                                                                    {isPending ? 'Pendente' : 'Aprovado'}
                                                                </span>
                                                                <span className="text-[10px] text-gray-500">
                                                                    Unidade: <strong className="text-indigo-600">{userUnit?.name || u.unitId || 'Sem Unidade'}</strong>
                                                                </span>
                                                            </div>
                                                        </div>

                                                        <div className="flex gap-1 items-center">
                                                            {isPending && (
                                                                <button
                                                                    onClick={() => handleUpdateUserPermission(u.uid, 'status', 'approved')}
                                                                    className="px-2 py-1 bg-green-100 text-green-700 hover:bg-green-200 rounded-lg text-xs font-bold transition-all"
                                                                >
                                                                    <i className="fas fa-check mr-1"></i>Aprovar
                                                                </button>
                                                            )}
                                                            {u.email && (
                                                                <button
                                                                    onClick={() => handleSendPasswordReset(u.email)}
                                                                    className="px-2 py-1 bg-orange-50 text-orange-600 hover:bg-orange-100 rounded-lg text-xs font-bold transition-all"
                                                                    title="Enviar e-mail de redefinição de senha"
                                                                >
                                                                    <i className="fas fa-key mr-1"></i>Senha
                                                                </button>
                                                            )}
                                                            <button
                                                                onClick={() => handleDeleteUser(u.uid)}
                                                                className="p-1 text-red-500 hover:bg-red-50 rounded"
                                                            >
                                                                <i className="fas fa-trash-alt"></i>
                                                            </button>
                                                        </div>
                                                    </div>

                                                    <div className="pt-2 border-t border-gray-100 grid grid-cols-1 gap-2">
                                                        {userData.isAdmin && (
                                                            <div>
                                                                <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Mudar Unidade</label>
                                                                <select
                                                                    value={u.unitId || ''}
                                                                    onChange={(e) => handleUpdateUserPermission(u.uid, 'unitId', e.target.value)}
                                                                    className="w-full h-9 px-2 border border-gray-200 rounded-lg text-xs bg-white"
                                                                >
                                                                    <option value="">Sem unidade...</option>
                                                                    {units.map(unit => (
                                                                        <option key={unit.id} value={unit.id}>{unit.name}</option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                        )}

                                                        <div className="space-y-1.5 bg-white p-3 rounded-lg border border-gray-100">
                                                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Permissões</p>
                                                            <div className="grid grid-cols-2 gap-2 text-xs">
                                                                <label className="flex items-center gap-2 cursor-pointer text-gray-600 font-normal">
                                                                    <input
                                                                        type="checkbox"
                                                                        className="rounded text-indigo-600 w-4 h-4"
                                                                        checked={u.permissions?.canView ?? true}
                                                                        onChange={(e) => handleUpdateUserPermission(u.uid, 'canView', e.target.checked)}
                                                                    />
                                                                    <span>Visualizar Escala</span>
                                                                </label>
                                                                <label className="flex items-center gap-2 cursor-pointer text-gray-600 font-normal">
                                                                    <input
                                                                        type="checkbox"
                                                                        className="rounded text-indigo-600 w-4 h-4"
                                                                        checked={u.permissions?.canEdit ?? true}
                                                                        onChange={(e) => handleUpdateUserPermission(u.uid, 'canEdit', e.target.checked)}
                                                                    />
                                                                    <span>Editar Turno Próprio</span>
                                                                </label>
                                                                <label className="flex items-center gap-2 cursor-pointer text-gray-600 font-normal">
                                                                    <input
                                                                        type="checkbox"
                                                                        className="rounded text-indigo-600 w-4 h-4"
                                                                        checked={u.permissions?.canUpload ?? false}
                                                                        onChange={(e) => handleUpdateUserPermission(u.uid, 'canUpload', e.target.checked)}
                                                                    />
                                                                    <span>Enviar Escala</span>
                                                                </label>
                                                                <label className="flex items-center gap-2 cursor-pointer text-gray-600 font-normal">
                                                                    <input
                                                                        type="checkbox"
                                                                        className="rounded text-indigo-600 w-4 h-4"
                                                                        checked={u.permissions?.canDelete ?? false}
                                                                        onChange={(e) => handleUpdateUserPermission(u.uid, 'canDelete', e.target.checked)}
                                                                    />
                                                                    <span>Excluir Escala</span>
                                                                </label>
                                                                <label className="flex items-center gap-2 cursor-pointer text-gray-600 col-span-2 pt-1 border-t border-gray-50 font-normal">
                                                                    <input
                                                                        type="checkbox"
                                                                        className="rounded text-indigo-600 w-4 h-4"
                                                                        checked={u.permissions?.isUnitAdmin ?? false}
                                                                        onChange={(e) => handleUpdateUserPermission(u.uid, 'isUnitAdmin', e.target.checked)}
                                                                    />
                                                                    <span className="font-semibold text-indigo-600">Admin da Unidade</span>
                                                                </label>
                                                                {userData.isAdmin && (
                                                                    <label className="flex items-center gap-2 cursor-pointer text-gray-600 col-span-2 font-normal">
                                                                        <input
                                                                            type="checkbox"
                                                                            className="rounded text-indigo-600 w-4 h-4"
                                                                            checked={u.isAdmin ?? false}
                                                                            onChange={(e) => handleUpdateUserPermission(u.uid, 'isAdmin', e.target.checked)}
                                                                        />
                                                                        <span className="font-semibold text-rose-600">Admin Global</span>
                                                                    </label>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    {allUsers.length === 0 && (
                                        <p className="text-gray-400 text-xs text-center py-4">Nenhum usuário encontrado.</p>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* ALTERAÇÃO DE SENHA PESSOAL (Disponível para qualquer administrador logado) */}
                        <div className="bg-white p-5 rounded-xl shadow-sm border border-orange-100">
                            <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
                                <i className="fas fa-key text-orange-500"></i> Alterar Minha Senha
                            </h3>
                            <form onSubmit={handlePasswordChangeSubmit} className="space-y-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 mb-1">Nova Senha</label>
                                    <input
                                        type="password"
                                        placeholder="Nova senha (min. 6 caracteres)"
                                        className="w-full h-11 px-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                                        value={myNewPassword}
                                        onChange={e => setMyNewPassword(e.target.value)}
                                        required
                                    />
                                </div>
                                <Button type="submit" className="w-full h-11 text-sm bg-orange-500 hover:bg-orange-600">
                                    Atualizar Senha
                                </Button>
                            </form>
                        </div>
                    </div>
                )}
            </main>

            <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-6 py-3 flex justify-between items-center z-40 pb-safe">
                <button
                    onClick={() => setActiveTab('home')}
                    className={`flex flex-col items-center gap-1 text-xs font-medium transition-colors ${activeTab === 'home' ? 'text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}
                >
                    <i className="fas fa-calendar-alt text-xl mb-0.5"></i>
                    Escala
                </button>
                <button
                    onClick={() => setActiveTab('stats')}
                    className={`flex flex-col items-center gap-1 text-xs font-medium transition-colors ${activeTab === 'stats' ? 'text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}
                >
                    <i className="fas fa-chart-pie text-xl mb-0.5"></i>
                    Estatísticas
                </button>
                <button
                    onClick={() => setActiveTab('projection')}
                    className={`flex flex-col items-center gap-1 text-xs font-medium transition-colors ${activeTab === 'projection' ? 'text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}
                >
                    <i className="fas fa-calculator text-xl mb-0.5"></i>
                    Projeção
                </button>
                {(userData?.isAdmin || userData?.permissions?.isUnitAdmin) && (
                    <button
                        onClick={() => setActiveTab('admin')}
                        className={`flex flex-col items-center gap-1 text-xs font-medium transition-colors ${activeTab === 'admin' ? 'text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}
                    >
                        <i className="fas fa-user-shield text-xl mb-0.5"></i>
                        {allUsers.filter(u => u.status === 'pending' && (userData.isAdmin || u.unitId === userData.unitId)).length > 0 && (
                            <span className="absolute top-3 ml-4 w-2 h-2 bg-red-500 rounded-full animate-ping"></span>
                        )}
                        Admin
                    </button>
                )}
            </nav>

            {toast && (
                <div className={`fixed bottom-24 left-4 right-4 p-4 rounded-lg shadow-lg text-white text-center font-bold text-sm transition-all ${toast.type === 'error' ? 'bg-red-500' : 'bg-green-600'} z-50`}>
                    {toast.msg}
                </div>
            )}

            {isEditModalOpen && selectedCell && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden animate-fade-in text-left">
                        <div className="p-4 border-b bg-gray-50">
                            <h3 className="font-bold text-gray-800">Editar Turno</h3>
                            <p className="text-sm text-gray-500">{selectedCell.opName} - Dia {selectedCell.dayIndex + 1}</p>
                        </div>
                        <div className="p-6">
                            <Select
                                label="Novo Turno"
                                value={selectedCell.shift}
                                onChange={(e) => setSelectedCell({ ...selectedCell, shift: e.target.value })}
                                options={Object.entries(SHIFT_CONFIG).map(([k, v]) => ({ value: k, label: `${k} - ${v.name}` }))}
                            />
                        </div>
                        <div className="p-4 flex gap-3 bg-gray-50">
                            <Button variant="secondary" className="flex-1" onClick={() => setEditModalOpen(false)}>Cancelar</Button>
                            <Button className="flex-1" onClick={() => saveShiftChange(selectedCell.shift)}>Salvar</Button>
                        </div>
                    </div>
                </div>
            )}

            {editingUnit && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden animate-fade-in text-left">
                        <div className="p-4 border-b bg-gray-50">
                            <h3 className="font-bold text-gray-800">Editar Dados da Unidade</h3>
                            <p className="text-sm text-gray-500">ID: {editingUnit.id}</p>
                        </div>
                        <div className="p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-gray-500 mb-1">Nome da Unidade</label>
                                <input
                                    type="text"
                                    className="w-full h-11 px-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-sm bg-white text-gray-700"
                                    value={editUnitName}
                                    onChange={e => setEditUnitName(e.target.value)}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-500 mb-1">E-mail do Administrador</label>
                                <input
                                    type="email"
                                    className="w-full h-11 px-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-sm bg-white text-gray-700"
                                    value={editUnitAdminEmail}
                                    onChange={e => setEditUnitAdminEmail(e.target.value)}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-500 mb-1">Descrição</label>
                                <input
                                    type="text"
                                    className="w-full h-11 px-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-sm bg-white text-gray-700"
                                    value={editUnitDescription}
                                    onChange={e => setEditUnitDescription(e.target.value)}
                                />
                            </div>
                        </div>
                        <div className="p-4 flex gap-3 bg-gray-50">
                            <Button variant="secondary" className="flex-1" onClick={() => setEditingUnit(null)}>Cancelar</Button>
                            <Button className="flex-1" onClick={saveUnitEdit}>Salvar</Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
