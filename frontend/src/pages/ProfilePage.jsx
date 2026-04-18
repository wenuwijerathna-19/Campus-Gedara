import { useState, useContext, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { User, Lock, Mail, Phone, MapPin, FileText, GraduationCap, Calendar, Clock } from 'lucide-react';

const ProfilePage = () => {
    // --- Profile State ---
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [mobile, setMobile] = useState('');
    const [address, setAddress] = useState('');
    const [password, setPassword] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [mobileError, setMobileError] = useState('');

    const { userInfo, updateProfile } = useContext(AuthContext);
    const navigate = useNavigate();

    // --- Activity State ---
    const [activeTab, setActiveTab] = useState('groups');

    // Safe Static Data since no backend is connected and user requested no data fallback.
    const groups = [];
    const materials = [];
    const joinedEvents = [];
    const bookings = [];

    useEffect(() => {
        if (!userInfo) {
            navigate('/login');
        } else {
            setName(userInfo.name || '');
            setEmail(userInfo.email || '');
            setMobile(userInfo.mobile || '');
            setAddress(userInfo.address || '');
        }
    }, [navigate, userInfo]);

    const validateMobile = (val) => {
        if (!val) return "";
        if (!/^\d+$/.test(val)) return "Mobile number must contain only digits";
        if (val.length !== 10) return "Mobile number must be exactly 10 digits";
        return "";
    };

    const submitHandler = async (e) => {
        e.preventDefault();
        setMessage('');
        setError('');
        if (mobileError) return;

        const res = await updateProfile({ _id: userInfo._id, name, email, mobile, address, password });
        if (res.success) {
            setMessage('Profile updated successfully!');
            setPassword('');
        } else {
            setError(res.message);
        }
    };

    const tabs = [
        { id: 'groups', label: 'Joined Groups', count: groups.length, icon: GraduationCap },
        { id: 'materials', label: 'My Documents', count: materials.length, icon: FileText },
        { id: 'events', label: 'Events Joined', count: joinedEvents.length, icon: Calendar },
        { id: 'bookings', label: 'Resource Bookings', count: bookings.length, icon: Clock }
    ];

    return (
        <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-dark-bg font-sans transition-colors duration-500">
            {/* Spacer for transparent navbar area */}
             <div className="h-20 w-full shrink-0"></div>

            {/* Main Content Area */}
            <div className="flex-1 bg-gradient-to-br from-[#8ca0b3] via-[#cbdbe8] to-[#eaf2f7] dark:from-slate-900 dark:to-slate-800 pt-12 pb-20 px-4 sm:px-6 lg:px-8">
                <div className="max-w-[1400px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                
                {/* --- LEFT COLUMN: PROFILE --- */}
                <div className="lg:col-span-4 bg-white dark:bg-dark-card rounded-3xl shadow-xl overflow-hidden relative border border-white/20 dark:border-slate-800 p-8 h-fit lg:sticky lg:top-28 transition-colors duration-500">
                    <div className="absolute -top-20 -left-20 w-40 h-40 bg-indigo-500 rounded-full mix-blend-multiply filter blur-2xl opacity-10"></div>
                    
                    <div className="text-center mb-8 pt-4">
                        <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-[2rem] mx-auto flex items-center justify-center mb-4 shadow-lg shadow-indigo-200 dark:shadow-none">
                            <User className="w-8 h-8 text-white" />
                        </div>
                        <h2 className="text-2xl font-black text-gray-900 dark:text-dark-text-main">User Profile</h2>
                        <p className="text-gray-500 dark:text-dark-text-muted mt-2 text-sm">Manage your details & account</p>
                    </div>

                    {error && (
                        <div className='bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/20 p-4 mb-6 rounded-2xl'>
                            <p className='text-sm text-red-700 dark:text-red-400 font-bold'>{error}</p>
                        </div>
                    )}
                    {message && (
                        <div className='bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-100 dark:border-emerald-900/20 p-4 mb-6 rounded-2xl'>
                            <p className='text-sm text-emerald-700 dark:text-emerald-400 font-bold'>{message}</p>
                        </div>
                    )}

                    <form onSubmit={submitHandler} className="space-y-4">
                        <div>
                            <label className="block text-xs font-black uppercase text-gray-400 dark:text-dark-text-muted mb-1.5 ml-1 tracking-widest">Full Name</label>
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400 dark:text-dark-text-muted group-focus-within:text-indigo-500 dark:group-focus-within:text-dark-accent">
                                    <User className="h-4 w-4" />
                                </div>
                                <input required value={name} onChange={(e) => setName(e.target.value)} className="block w-full pl-11 pr-4 py-3.5 bg-gray-50 dark:bg-dark-bg/50 border border-slate-100 dark:border-slate-800 rounded-2xl font-bold text-gray-900 dark:text-dark-text-main focus:ring-2 focus:ring-indigo-500 dark:focus:ring-dark-accent transition-all outline-none" />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-black uppercase text-gray-400 dark:text-dark-text-muted mb-1.5 ml-1 tracking-widest">Email Address</label>
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400 dark:text-dark-text-muted group-focus-within:text-indigo-500 dark:group-focus-within:text-dark-accent">
                                    <Mail className="h-4 w-4" />
                                </div>
                                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="block w-full pl-11 pr-4 py-3.5 bg-gray-50 dark:bg-dark-bg/50 border border-slate-100 dark:border-slate-800 rounded-2xl font-bold text-gray-900 dark:text-dark-text-main focus:ring-2 focus:ring-indigo-500 dark:focus:ring-dark-accent transition-all outline-none" />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-black uppercase text-gray-400 dark:text-dark-text-muted mb-1.5 ml-1 tracking-widest">Mobile Number</label>
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400 dark:text-dark-text-muted group-focus-within:text-indigo-500 dark:group-focus-within:text-dark-accent">
                                    <Phone className="h-4 w-4" />
                                </div>
                                <input 
                                    type="tel" 
                                    value={mobile} 
                                    onChange={(e) => {
                                        const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                                        setMobile(val);
                                        setMobileError(validateMobile(val));
                                    }} 
                                    className={`block w-full pl-11 pr-4 py-3.5 bg-gray-50 dark:bg-dark-bg/50 border rounded-2xl font-bold text-gray-900 dark:text-dark-text-main focus:ring-2 transition-all outline-none ${
                                        mobileError ? 'border-red-400 focus:ring-red-500' : 'border-slate-100 dark:border-slate-800 focus:ring-indigo-500 dark:focus:ring-dark-accent'
                                    }`} 
                                />
                                {mobileError && (
                                    <p className="mt-1.5 ml-1 text-[11px] font-bold text-red-500 dark:text-red-400 animate-in fade-in slide-in-from-left-2 duration-300">
                                        {mobileError}
                                    </p>
                                )}
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-black uppercase text-gray-400 dark:text-dark-text-muted mb-1.5 ml-1 tracking-widest">Address</label>
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400 dark:text-dark-text-muted group-focus-within:text-indigo-500 dark:group-focus-within:text-dark-accent">
                                    <MapPin className="h-4 w-4" />
                                </div>
                                <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="block w-full pl-11 pr-4 py-3.5 bg-gray-50 dark:bg-dark-bg/50 border border-slate-100 dark:border-slate-800 rounded-2xl font-bold text-gray-900 dark:text-dark-text-main focus:ring-2 focus:ring-indigo-500 dark:focus:ring-dark-accent transition-all outline-none" />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-black uppercase text-gray-400 dark:text-dark-text-muted mb-1.5 ml-1 tracking-widest">New Password</label>
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400 dark:text-dark-text-muted group-focus-within:text-indigo-500 dark:group-focus-within:text-dark-accent">
                                    <Lock className="h-4 w-4" />
                                </div>
                                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Leave blank to keep current" className="block w-full pl-11 pr-4 py-3.5 bg-gray-50 dark:bg-dark-bg/50 border border-slate-100 dark:border-slate-800 rounded-2xl font-bold text-gray-900 dark:text-dark-text-main focus:ring-2 focus:ring-indigo-500 dark:focus:ring-dark-accent transition-all outline-none placeholder:font-medium placeholder:text-gray-400 dark:placeholder:text-dark-text-muted/40" />
                            </div>
                        </div>

                        <button type="submit" className="w-full py-4 bg-indigo-600 dark:bg-dark-accent text-white font-black tracking-wide rounded-2xl shadow-xl shadow-indigo-200 dark:shadow-none hover:shadow-indigo-300 dark:hover:bg-indigo-700 hover:-translate-y-0.5 transition-all duration-300 mt-6 active:scale-95">
                            SAVE CHANGES
                        </button>
                    </form>
                </div>

                {/* --- RIGHT COLUMN: ACTIVITY PANEL --- */}
                <div className="lg:col-span-8 space-y-6">
                    <div className="bg-white dark:bg-dark-card rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 p-3 flex overflow-x-auto no-scrollbar gap-2 lg:sticky lg:top-28 z-20 transition-colors duration-500">
                        {tabs.map(tab => {
                            const active = activeTab === tab.id;
                            const Icon = tab.icon;
                            return (
                                <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`flex items-center gap-2 px-5 py-3.5 rounded-2xl shrink-0 transition-all font-bold text-sm ${active ? 'bg-slate-900 dark:bg-dark-accent text-white shadow-xl shadow-slate-200 dark:shadow-none' : 'text-slate-500 dark:text-dark-text-muted hover:bg-slate-50 dark:hover:bg-dark-bg/50'}`}>
                                    <Icon className="w-4 h-4" /> 
                                    {tab.label} 
                                    <span className={`px-2 py-0.5 rounded-lg text-xs ${active ? 'bg-white/20' : 'bg-slate-200 dark:bg-dark-bg/80 dark:text-dark-text-muted'}`}>{tab.count}</span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="bg-white dark:bg-dark-card rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 p-8 min-h-[500px] transition-colors duration-500">
                        <EmptyState msg={`No ${activeTab} available yet.`} />
                    </div>
                </div>
            </div>
            </div>
        </div>
    );
};

const EmptyState = ({msg}) => (
    <div className="p-12 text-center flex flex-col items-center justify-center gap-4">
        <div className="w-16 h-16 bg-slate-100 dark:bg-dark-bg/50 rounded-[2rem] flex items-center justify-center">
            <span className="text-2xl opacity-50">📁</span>
        </div>
        <p className="text-slate-400 dark:text-dark-text-muted/60 font-bold">{msg}</p>
    </div>
);

export default ProfilePage;
