import { useState, useMemo, useRef, useEffect, useContext } from 'react'
import { AuthContext } from '../context/AuthContext'
import io from 'socket.io-client'
import { BookOpen, ArrowLeft, Lock, ChevronRight, ArrowRight, Users, GraduationCap, Calendar, Clock, Star, Play, FileText, Book, Plus, Share2, Award, ThumbsUp, Pencil, Trash2, Bell, Brain, Library, Upload, Download, FolderOpen, Sparkles, Bookmark, MessageSquare, Edit2, Trash } from 'lucide-react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import { groupMaterials, academicSchedules } from '../data/mockData'
import axios from 'axios'

const staticYears = [
    { id: 'y1', label: 'Year 1', desc: 'Freshman Foundation', stats: '12 Active Groups', color: 'from-blue-600 to-indigo-700', bgFade: 'bg-blue-100', iconColor: 'text-blue-700' },
    { id: 'y2', label: 'Year 2', desc: 'Core Modules', stats: '24 Active Groups', color: 'from-emerald-500 to-teal-600', bgFade: 'bg-emerald-100', iconColor: 'text-emerald-700' },
    { id: 'y3', label: 'Year 3', desc: 'Advanced Topics', stats: '18 Active Groups', color: 'from-amber-500 to-orange-600', bgFade: 'bg-amber-100', iconColor: 'text-amber-700' },
    { id: 'y4', label: 'Year 4', desc: 'Final Project', stats: '8 Active Groups', color: 'from-purple-600 to-rose-600', bgFade: 'bg-purple-100', iconColor: 'text-purple-700' }
];

const staticSemesters = [
    { id: 's1', label: 'Semester 1', desc: 'First half of the academic year', stats: '20+ Subjects', color: 'from-violet-600 to-fuchsia-700', bgFade: 'bg-violet-100', iconColor: 'text-violet-700' },
    { id: 's2', label: 'Semester 2', desc: 'Second half of the academic year', stats: '18+ Subjects', color: 'from-cyan-500 to-blue-600', bgFade: 'bg-cyan-100', iconColor: 'text-cyan-700' }
];

const StudyPage = () => {
    const [searchParams, setSearchParams] = useSearchParams()
    const navigate = useNavigate()

    const selectedYear = searchParams.get('y') || null
    const selectedSemester = searchParams.get('s') || null
    const selectedSubject = searchParams.get('sub') || null
    const selectedGroup = searchParams.get('g') || null

    const updateParams = (updates, deletes) => {
        const newParams = new URLSearchParams(searchParams)
        Object.entries(updates).forEach(([k, v]) => newParams.set(k, v))
        deletes.forEach(k => newParams.delete(k))
        setSearchParams(newParams)
    }

    const setSelectedYear = (val) => val ? updateParams({ y: val }, ['s', 'sub', 'g']) : updateParams({}, ['y', 's', 'sub', 'g'])
    const setSelectedSemester = (val) => val ? updateParams({ s: val }, ['sub', 'g']) : updateParams({}, ['s', 'sub', 'g'])
    const [joinedGroups, setJoinedGroups] = useState([])
    const [ratingModal, setRatingModal] = useState({ show: false, type: null, id: null, title: '', rating: 0, reviews: 0, comment: '', comments: [] })
    const [editModal, setEditModal] = useState({ show: false, type: null, material: null })
    const [hoveredStar, setHoveredStar] = useState(0)
    const [userRatings, setUserRatings] = useState({})
    const [addModal, setAddModal] = useState({ show: false, type: null })
    const [localMaterials, setLocalMaterials] = useState(groupMaterials)
    const [localReminders, setLocalReminders] = useState([])
    const [reminderModal, setReminderModal] = useState({ show: false, mode: 'add', reminder: null })
    const [dragOver, setDragOver] = useState(false)
    const [dragOverImg, setDragOverImg] = useState(false)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [activeTab, setActiveTab] = useState('notes')
    const [addModalFile, setAddModalFile] = useState(null)
    const [addModalImage, setAddModalImage] = useState(null)
    const [editModalImage, setEditModalImage] = useState(null)
    const [formError, setFormError] = useState('')
    const fileInputRef = useRef(null)
    const { userInfo, setUserInfo } = useContext(AuthContext)
    const [showAuthModal, setShowAuthModal] = useState(false)
    const [summaryModal, setSummaryModal] = useState({ show: false, material: null, summary: '', loading: false, error: '' })
    const [commentsModal, setCommentsModal] = useState({ show: false, video: null, newComment: '' })

    // DB-backed bookmark: keyed by materialId -> { bookmarked, count }
    const [bookmarkState, setBookmarkState] = useState({});

    const handleBookmark = async (noteId) => {
        if (!userInfo) { setShowAuthModal(true); return; }
        if (!noteId) { console.error('No noteId provided'); return; }
        // Optimistic update
        const current = bookmarkState[noteId] || { bookmarked: false, count: 0 };
        const isVideo = localMaterials.videos.some(v => v.id === noteId);

        // If it's a video and already bookmarked, prevent un-bookmarking
        if (isVideo && current.bookmarked) {
            console.log('Videos cannot be unsaved.');
            return;
        }

        const newBookmarked = !current.bookmarked;
        setBookmarkState(prev => ({
            ...prev,
            [noteId]: { bookmarked: newBookmarked, count: newBookmarked ? current.count + 1 : Math.max(0, current.count - 1) }
        }));
        try {
            const userId = userInfo._id || userInfo.id;
            const { data } = await axios.post(`/api/study-materials/${noteId}/bookmark`, { userId });

            // Sync with local component state (for counts)
            setBookmarkState(prev => ({
                ...prev,
                [noteId]: { bookmarked: data.bookmarked, count: data.bookmarkCount }
            }));

            // Sync with global AuthContext (for Home Page & persistence)
            const newUserInfo = { ...userInfo, noteBookmarks: data.noteBookmarks || [] };
            setUserInfo(newUserInfo);
            localStorage.setItem('userInfo', JSON.stringify(newUserInfo));

        } catch (error) {
            // Revert on error
            setBookmarkState(prev => ({ ...prev, [noteId]: current }));
            console.error('Bookmark error:', error.response?.data || error.message);
        }
    };

    useEffect(() => {
        if (!addModal.show && !reminderModal.show) {
            setFormError('')
        }
    }, [addModal.show, reminderModal.show])

    const [dbStudyGroups, setDbStudyGroups] = useState([]);
    const [dbStudyMaterials, setDbStudyMaterials] = useState([]);

    const fetchGroupMaterials = async (groupId) => {
        try {
            const { data } = await axios.get(`/api/study-materials/${groupId}`);
            setDbStudyMaterials(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error("Error fetching study materials:", error);
            setDbStudyMaterials([]);
        }
    };

    const convertToBase64 = (file) => {
        return new Promise((resolve, reject) => {
            const fileReader = new FileReader();
            fileReader.readAsDataURL(file);
            fileReader.onload = () => {
                resolve(fileReader.result);
            };
            fileReader.onerror = (error) => {
                reject(error);
            };
        });
    };

    const handleDownload = (fileData, fileName) => {
        if (!fileData) {
            alert("No file data available for this material.");
            return;
        }

        try {
            // Check if it's a base64 string with protocol
            const base64Link = fileData.includes('base64,') ? fileData : `data:application/pdf;base64,${fileData}`;

            const link = document.createElement('a');
            link.href = base64Link;
            link.download = fileName || 'PassPaper.pdf';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        } catch (err) {
            console.error("Download error:", err);
            alert("Failed to download the file.");
        }
    };

    const filteredGroups = useMemo(() => {
        return dbStudyGroups.filter(g => g.year === selectedYear && g.semester === selectedSemester);
    }, [dbStudyGroups, selectedYear, selectedSemester]);

    const dynamicSubjects = useMemo(() => {
        const subjects = [];
        filteredGroups.forEach((g) => {
            let subj = subjects.find((s) => s.code === g.subjectCode);
            if (!subj) {
                subj = {
                    id: g.subjectCode,
                    name: g.subjectName,
                    code: g.subjectCode,
                    image: g.image || null,
                    microGroups: []
                };
                subjects.push(subj);
            }
            subj.microGroups.push({
                id: g._id,
                name: g.groupName,
                members: g.members || 1,
                image: g.image || null
            });
        });
        return subjects;
    }, [filteredGroups]);

    const activeGroupFromDB = dbStudyGroups.find(g => g._id === selectedGroup);
    const currentGroupData = activeGroupFromDB ? {
        id: activeGroupFromDB._id,
        name: activeGroupFromDB.groupName,
        members: activeGroupFromDB.members || 1
    } : null;

    const currentYearData = staticYears.find(y => y.id === selectedYear)
    const currentSemesterData = staticSemesters.find(s => s.id === selectedSemester)
    const currentSubjectData = dynamicSubjects.find(s => s.id === selectedSubject)

    useEffect(() => {
        let interval;
        const fetchGroups = async () => {
            try {
                const { data } = await axios.get('/api/study-groups');
                setDbStudyGroups(Array.isArray(data) ? data : []);
            } catch (error) {
                console.error("Error fetching study groups:", error);
                setDbStudyGroups([]);
            }
        };
        fetchGroups();
        interval = setInterval(fetchGroups, 10000); // Auto-refresh every 10 seconds
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if (selectedGroup) {
            fetchGroupMaterials(selectedGroup);
        }
    }, [selectedGroup]);

    const fetchReminders = async () => {
        if (!userInfo) return;
        try {
            if (!userInfo?.token) return;
            const config = { headers: { Authorization: `Bearer ${userInfo.token}` } };
            const { data } = await axios.get('/api/reminders', config);
            setLocalReminders(data);
        } catch (error) {
            console.error("Error fetching reminders:", error);
        }
    };

    useEffect(() => {
        fetchReminders();

        const socket = io();
        socket.on('reminder_created', (newReminder) => {
            if (userInfo && newReminder.user === (userInfo._id || userInfo.id)) {
                setLocalReminders(prev => [newReminder, ...prev]);
            }
        });
        socket.on('reminder_updated', (updatedReminder) => {
            if (userInfo && updatedReminder.user === (userInfo._id || userInfo.id)) {
                setLocalReminders(prev => prev.map(r => (r._id === updatedReminder._id || r.id === updatedReminder._id) ? updatedReminder : r));
            }
        });
        socket.on('reminder_deleted', (id) => {
            setLocalReminders(prev => prev.filter(r => (r._id !== id && r.id !== id)));
        });

        return () => socket.disconnect();
    }, [userInfo]);

    // Initialize bookmarkState when materials load from DB (notes + videos)
    useEffect(() => {
        if (dbStudyMaterials.length > 0 && userInfo) {
            const initialState = {};
            dbStudyMaterials.filter(m => m.type === 'notes' || m.type === 'videos').forEach(m => {
                const bookmarks = m.bookmarks || [];
                const isBookmarked = userInfo.noteBookmarks?.includes(m._id.toString()) || bookmarks.includes(userInfo._id.toString());
                initialState[m._id] = {
                    bookmarked: isBookmarked,
                    count: bookmarks.length
                };
            });
            setBookmarkState(initialState);
        }
    }, [dbStudyMaterials, userInfo?.noteBookmarks, userInfo?._id]);

    const handleJoinGroup = (groupId) => {
        if (!userInfo) {
            setShowAuthModal(true)
            return
        }
        if (!joinedGroups.includes(groupId)) {
            setJoinedGroups([...joinedGroups, groupId])
        }
    }

    const handleRatingSubmit = async (score) => {
        const { id } = ratingModal
        if (!userInfo) { setShowAuthModal(true); return; }
        if (!ratingModal.comment.trim()) {
            alert("Please provide a short comment with your rating.");
            return;
        }

        try {
            const { data } = await axios.post(`/api/study-materials/${id}/comments`, {
                userId: userInfo._id || userInfo.id,
                userName: userInfo.name || userInfo.username || 'Student',
                text: ratingModal.comment,
                rating: score
            });

            // Update global db state
            setDbStudyMaterials(prev => prev.map(m => 
                m._id === id ? { ...m, rating: data.rating, reviews: data.reviews, comments: data.comments } : m
            ));

            setRatingModal(prev => ({ 
                ...prev, 
                rating: data.rating, 
                reviews: data.reviews, 
                comments: data.comments,
                comment: '' 
            }));
            
            // Also update localMaterials for non-DB fallback if needed
            const updated = { ...localMaterials }
            Object.keys(updated).forEach(groupKey => {
                const group = updated[groupKey]
                if (group[ratingModal.type]) {
                    const material = group[ratingModal.type].find(m => m.id === id)
                    if (material) {
                        material.rating = data.rating
                        material.reviews = data.reviews
                    }
                }
            })
            setLocalMaterials(updated)
            
        } catch (err) {
            console.error("Error submitting review:", err);
            alert("Failed to submit review. Make sure you are logged in.");
        }
        setHoveredStar(0)
    }

    const handleManualAdjustment = (delta) => {
        const { type, id } = ratingModal
        const updated = { ...localMaterials }
        const group = updated[selectedGroup]
        const material = group[type].find(m => m.id === id)

        if (material) {
            const currentRating = Math.round(material.rating)
            const newRating = Math.min(5, Math.max(1, currentRating + delta))
            material.rating = newRating
            if (!userRatings[id]) {
                material.reviews += 1
                setUserRatings({ ...userRatings, [id]: newRating })
            }
            setLocalMaterials(updated)
            setRatingModal({ ...ratingModal, rating: newRating })
        }
    }

    const handleReviewClick = (type, materialId, title, currentRating, currentReviews) => {
        const dbMaterial = dbStudyMaterials.find(m => m._id === materialId);
        setRatingModal({ 
            show: true, 
            type, 
            id: materialId, 
            title, 
            rating: currentRating, 
            reviews: currentReviews, 
            comment: '',
            comments: dbMaterial?.comments || []
        })
    }

    const handleSummarize = async (material) => {
        setSummaryModal({ show: true, material, summary: '', loading: true, error: '' });
        try {
            const { data } = await axios.post(`/api/study-materials/${material.id}/summarize`);
            setSummaryModal(prev => ({ ...prev, summary: data.summary, loading: false }));
        } catch (error) {
            console.error("Summarization error:", error);
            setSummaryModal(prev => ({
                ...prev,
                loading: false,
                error: error.response?.data?.message || "Failed to generate AI summary. Please ensure GEMINI_API_KEY is configured."
            }));
        }
    };

    const handleEditSubmit = async (e) => {
        e.preventDefault()
        setFormError('')
        const formData = new FormData(e.target)
        const newTitle = formData.get('title')
        const newDescription = formData.get('description')
        const { type, material } = editModal

        setIsSubmitting(true);
        try {
            let base64Image = undefined;
            if (editModalImage) {
                base64Image = await convertToBase64(editModalImage);
            }

            if (material.isDb && String(material.id).length === 24) {
                const payload = { title: newTitle, description: newDescription };
                if (base64Image) {
                    payload.coverImage = base64Image;
                }
                await axios.put(`/api/study-materials/${material.id}`, payload);
                fetchGroupMaterials(selectedGroup);
            } else {
                const updated = { ...localMaterials }
                const item = updated[selectedGroup][type].find(m => m.id === material.id)
                if (item) {
                    item.title = newTitle
                    if (newDescription !== undefined) item.description = newDescription
                    if (base64Image) item.imageUrl = base64Image
                    setLocalMaterials(updated)
                }
            }
            setEditModal({ show: false, type: null, material: null })
            setEditModalImage(null)
        } catch (error) {
            console.error("Error editing material:", error);
            setFormError("Failed to update material.");
        } finally {
            setIsSubmitting(false);
        }
    }

    const handleDeleteMaterial = async (type, id) => {
        if (window.confirm('Are you sure you want to delete this material?')) {

            // Try to delete from backend first if it looks like a DB object (Mongo ID format)
            if (String(id).length === 24 && !String(id).includes('-')) {
                try {
                    await axios.delete(`/api/study-materials/${id}`);
                    fetchGroupMaterials(selectedGroup);
                } catch (error) {
                    console.error("Error deleting material:", error);
                }
            }

            const updated = { ...localMaterials }
            if (updated[selectedGroup] && updated[selectedGroup][type]) {
                updated[selectedGroup][type] = updated[selectedGroup][type].filter(m => m.id !== id)
                setLocalMaterials(updated)
            }
        }
    }

    // ---- Video Comment Handler ----
    const handleCommentSubmit = async () => {
        if (!userInfo) { setShowAuthModal(true); return; }
        const text = commentsModal.newComment.trim();
        if (!text || !commentsModal.video?.id) return;

        try {
            const { data } = await axios.post(`/api/study-materials/${commentsModal.video.id}/comments`, {
                userId: userInfo._id || userInfo.id,
                userName: userInfo.name || userInfo.username || 'Student',
                text
            });
            // Update the video's comments in DB materials list
            setDbStudyMaterials(prev => prev.map(m =>
                m._id === commentsModal.video.id ? { ...m, comments: data.comments } : m
            ));
            setCommentsModal(prev => ({
                ...prev,
                newComment: '',
                video: { ...prev.video, comments: data.comments }
            }));
        } catch (err) {
            console.error('Error posting comment:', err);
        }
    };

    // ---- Material Handlers ----
    const handleManualAddMaterial = async (e) => {
        e.preventDefault()
        setFormError('')
        const formData = new FormData(e.target)
        const type = addModal.type
        const title = formData.get('title').trim()
        const description = formData.get('description')?.trim() || ''
        const extra = formData.get('extra').trim() // Year for papers, author for notes
        const file = addModalFile
        const imageFile = addModalImage

        if (!title) { setFormError('Title is required.'); return }
        if (title.length < 3) { setFormError('Title must be at least 3 characters.'); return }
        if (!extra) { setFormError(type === 'notes' ? 'Author Name is required.' : type === 'videos' ? 'Video URL is required.' : 'Academic Year is required.'); return }
        if (type === 'videos' && !extra.startsWith('http')) { setFormError('Please enter a valid URL starting with http:// or https://'); return }
        if (type === 'papers' && isNaN(extra)) { setFormError('Academic Year must be a valid number.'); return }
        if (file && file.size > 10 * 1024 * 1024) { setFormError('File size exceeds the 10MB limit.'); return }
        if (imageFile && imageFile.size > 10 * 1024 * 1024) { setFormError('Image size exceeds the 10MB limit.'); return }

        setIsSubmitting(true);
        try {
            let base64File = null;
            let base64Image = null;

            if (file) {
                base64File = await convertToBase64(file);
            }
            if (imageFile) {
                base64Image = await convertToBase64(imageFile);
            }

            const payload = {
                groupId: selectedGroup,
                type,
                title,
                description,
                author: extra,
                fileData: base64File,
                fileName: file ? file.name : null,
                fileSize: file ? (file.size / 1024).toFixed(1) + ' KB' : null,
                coverImage: base64Image,
                link: type === 'videos' ? extra : null,
                uploaderId: userInfo?._id
            };

            await axios.post('/api/study-materials', payload);

            fetchGroupMaterials(selectedGroup);

            setAddModalFile(null)
            setAddModalImage(null)
            setAddModal({ show: false, type: null })
        } catch (err) {
            setFormError(err.response?.data?.message || 'Error saving material');
            console.error(err);
        } finally {
            setIsSubmitting(false);
        }
    }

    // Dynamic Ranking Logic: Sort by rating (primary) and reviews (secondary)
    const sortedMaterials = useMemo(() => {
        const materials = localMaterials[selectedGroup] || { notes: [], papers: [], videos: [] }
        const sortFn = (a, b) => (b.rating - a.rating) || (b.reviews - a.reviews)

        const dbNotes = dbStudyMaterials.filter(m => m.type === 'notes').map(m => ({
            id: m._id, title: m.title, author: m.author, description: m.description, reviews: m.reviews, rating: m.rating, imageUrl: m.coverImage, fileUrl: m.fileData, fileName: m.fileName, fileSize: m.fileSize, isTutorMaterial: m.isTutorMaterial, isDb: true, uploaderId: m.uploaderId, bookmarks: m.bookmarks || []
        }))

        const dbPapers = dbStudyMaterials.filter(m => m.type === 'papers').map(m => ({
            id: m._id, title: m.title, year: m.author, description: m.description, reviews: m.reviews, rating: m.rating, imageUrl: m.coverImage, fileUrl: m.fileData, isTutorMaterial: m.isTutorMaterial, isDb: true, uploaderId: m.uploaderId
        }))

        const dbVideos = dbStudyMaterials.filter(m => m.type === 'videos').map(m => ({
            id: m._id, title: m.title, link: m.link, description: m.description, reviews: m.reviews, rating: m.rating, imageUrl: m.coverImage, isTutorMaterial: m.isTutorMaterial, isDb: true, uploaderId: m.uploaderId
        }))

        return {
            notes: [...dbNotes, ...materials.notes].sort(sortFn),
            papers: [...dbPapers, ...materials.papers].sort(sortFn),
            videos: [...dbVideos, ...materials.videos].sort(sortFn)
        }
    }, [localMaterials, selectedGroup, dbStudyMaterials])

    const handleSaveReminder = async (e) => {
        e.preventDefault()
        setFormError('')
        const formData = new FormData(e.target)
        const title = formData.get('title').trim()
        const dueDate = formData.get('dueDate').trim()
        const subject = formData.get('subject').trim()
        const priority = formData.get('priority')

        if (!title || !dueDate || !subject) { setFormError('All fields are required.'); return }
        if (title.length < 3) { setFormError('Title must be at least 3 characters.'); return }

        if (!userInfo) { setShowAuthModal(true); return; }

        setIsSubmitting(true);
        try {
            if (!userInfo?.token) return;
            const config = { headers: { Authorization: `Bearer ${userInfo.token}` } };
            const payload = { title, dueDate, subject, priority };

            if (reminderModal.mode === 'add') {
                await axios.post('/api/reminders', payload, config);
            } else {
                await axios.put(`/api/reminders/${reminderModal.reminder._id || reminderModal.reminder.id}`, payload, config);
            }
            setReminderModal({ show: false, mode: 'add', reminder: null })
        } catch (error) {
            console.error("Error saving reminder:", error);
            setFormError("Failed to save reminder.");
        } finally {
            setIsSubmitting(false);
        }
    }

    const handleDeleteReminder = async (id) => {
        if (!userInfo) return;
        if (window.confirm('Are you sure you want to delete this reminder?')) {
            try {
                if (!userInfo?.token) return;
                const config = { headers: { Authorization: `Bearer ${userInfo.token}` } };
                await axios.delete(`/api/reminders/${id}`, config);
                setLocalReminders(localReminders.filter(r => (r._id !== id && r.id !== id)))
            } catch (error) {
                console.error("Error deleting reminder:", error);
            }
        }
    }

    const renderYearSelection = () => (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 w-full max-w-6xl animate-in fade-in slide-in-from-bottom-8 duration-1000">
            {staticYears.map((year) => (
                <button
                    key={year.id}
                    onClick={() => setSelectedYear(year.id)}
                    className="group relative p-6 sm:p-8 bg-white dark:bg-dark-card rounded-[2.5rem] shadow-[0_15px_50px_-12px_rgba(0,0,0,0.06)] hover:shadow-[0_30px_60px_-12px_rgba(0,0,0,0.12)] hover:-translate-y-2 transition-all duration-500 text-left border border-slate-100 dark:border-slate-800 overflow-hidden flex flex-col justify-between min-h-[280px]"
                >
                    {/* Ultra Vibrant Full Background Gradient */}
                    <div className={`absolute inset-0 bg-gradient-to-br ${year.color} opacity-[0.25] group-hover:opacity-[0.45] transition-opacity duration-500`} />

                    <div>
                        <div className={`w-14 h-14 ${year.bgFade} dark:bg-slate-800 rounded-[1.2rem] flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-500 shadow-sm relative z-10 border border-white dark:border-slate-700`}>
                            <GraduationCap className={`w-7 h-7 ${year.iconColor} dark:text-dark-accent`} />
                        </div>
                        <h3 className="text-2xl font-black text-gray-900 dark:text-dark-text-main mb-2 tracking-tight relative z-10">{year.label}</h3>
                        <p className="text-slate-500 dark:text-dark-text-muted text-sm font-semibold mb-1 relative z-10">{year.desc}</p>
                    </div>

                    <div className="relative z-10 mt-6 pt-6 flex items-center justify-end border-t border-slate-50/50 dark:border-slate-800">
                        <div className={`w-12 h-12 rounded-2xl bg-gradient-to-r ${year.color} flex items-center justify-center text-white opacity-0 translate-y-4 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-500 shadow-xl shadow-indigo-100/50`}>
                            <ArrowRight className="w-6 h-6" />
                        </div>
                    </div>
                </button>
            ))}
        </div>
    )

    const renderSemesterSelection = () => (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-4xl animate-in fade-in slide-in-from-bottom-8 duration-700 flex-1">
            {staticSemesters.map(sem => (
                <button
                    key={sem.id}
                    onClick={() => setSelectedSemester(sem.id)}
                    className="group relative p-6 sm:p-8 bg-white dark:bg-dark-card rounded-[2.5rem] shadow-[0_15px_50px_-12px_rgba(0,0,0,0.06)] hover:shadow-[0_30px_60px_-12px_rgba(0,0,0,0.12)] hover:-translate-y-2 transition-all duration-500 text-left border border-slate-100 dark:border-slate-800 overflow-hidden flex flex-col justify-between min-h-[260px]"
                >
                    {/* Ultra Vibrant Full Background Gradient */}
                    <div className={`absolute inset-0 bg-gradient-to-br ${sem.color} opacity-[0.25] group-hover:opacity-[0.45] transition-opacity duration-500`} />

                    <div>
                        <div className={`w-14 h-14 ${sem.bgFade} dark:bg-slate-800 rounded-[1.2rem] flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-500 shadow-sm relative z-10 border border-white dark:border-slate-700`}>
                            <Calendar className={`w-7 h-7 ${sem.iconColor} dark:text-dark-accent`} />
                        </div>
                        <h3 className="text-2xl font-black text-gray-900 dark:text-dark-text-main mb-2 tracking-tight relative z-10">{sem.label}</h3>
                        <p className="text-slate-500 dark:text-dark-text-muted text-sm font-semibold mb-1 relative z-10">{sem.desc}</p>
                    </div>

                    <div className="relative z-10 mt-6 pt-6 flex items-center justify-end border-t border-slate-50/50 dark:border-slate-800">
                        <div className={`w-12 h-12 rounded-2xl bg-gradient-to-r ${sem.color} flex items-center justify-center text-white opacity-0 translate-y-4 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-500 shadow-xl shadow-indigo-100/50`}>
                            <ArrowRight className="w-6 h-6" />
                        </div>
                    </div>
                </button>
            ))}
        </div>
    )

    const renderSubjectSelection = () => (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full max-w-5xl animate-in fade-in slide-in-from-bottom-8 duration-700">
            {dynamicSubjects.map(subject => (
                <div
                    key={subject.id}
                    className="group bg-white dark:bg-dark-card rounded-3xl shadow-[0_15px_45px_-15px_rgba(0,0,0,0.08)] hover:shadow-[0_25px_50px_-12px_rgba(30,41,59,0.15)] transition-all duration-300 hover:-translate-y-1.5 flex flex-col overflow-hidden border border-slate-100 dark:border-slate-800"
                >
                    {/* Cover Image Banner */}
                    <div className="relative h-56 w-full bg-slate-50 dark:bg-dark-bg shrink-0">
                        {subject.image ? (
                            <img src={subject.image} alt={subject.name} className="w-full h-full object-cover" />
                        ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-indigo-50 to-slate-100 dark:from-slate-800 dark:to-slate-900">
                                <BookOpen className="w-12 h-12 text-indigo-300 dark:text-dark-accent opacity-60" />
                            </div>
                        )}

                        {/* Floating Subject Code */}
                        <div className="absolute top-4 right-4 bg-white/95 dark:bg-dark-card/95 backdrop-blur-sm rounded-xl px-3 py-2 shadow-sm border border-white/50 dark:border-slate-700/50 flex items-center justify-center">
                            <span className="text-xs font-black text-indigo-600 dark:text-dark-accent tracking-widest uppercase">{subject.code}</span>
                        </div>
                    </div>

                    {/* Card Content body */}
                    <div className="p-7 flex flex-col flex-grow">
                        <h3 className="text-2xl font-bold text-gray-900 dark:text-dark-text-main mb-3">{subject.name}</h3>
                        <p className="text-[15px] leading-relaxed text-slate-500 dark:text-dark-text-muted mb-8 flex-grow">
                            Explore micro groups, study materials, and collaborative sessions for {subject.name}. Elevate your academic journey alongside your peers.
                        </p>

                        {/* Micro Groups Actions */}
                        <div className="space-y-3 mt-auto">
                            {subject.microGroups.map(group => (
                                <div key={group.id} className="flex gap-3 w-full items-stretch">
                                    <button
                                        onClick={() => updateParams({ sub: subject.id, g: group.id }, [])}
                                        className="flex-1 bg-indigo-600 hover:bg-indigo-700 dark:bg-dark-accent dark:hover:bg-indigo-600 text-white rounded-2xl py-3.5 px-6 flex items-center justify-center transition-colors shadow-sm"
                                    >
                                        <span className="font-bold text-sm tracking-widest uppercase">
                                            JOIN {group.name}
                                        </span>
                                    </button>
                                    <button
                                        onClick={() => updateParams({ sub: subject.id, g: group.id }, [])}
                                        className="w-14 items-center justify-center flex bg-white dark:bg-dark-card hover:bg-indigo-50 dark:hover:bg-dark-bg border border-slate-100 dark:border-slate-800 rounded-2xl transition-all text-slate-400 dark:text-dark-text-muted hover:text-indigo-600 dark:hover:text-dark-accent shrink-0 shadow-sm hover:shadow-md"
                                    >
                                        <ArrowRight className="w-5 h-5" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            ))}
            {dynamicSubjects.length === 0 && (
                <div className="col-span-full py-16 text-center text-slate-400 dark:text-dark-text-muted font-medium bg-white/50 dark:bg-dark-card/50 rounded-3xl border border-slate-100 dark:border-slate-800 border-dashed">
                    No subjects or study groups found for this semester.
                </div>
            )}
        </div>
    )

    const renderReminderModal = () => {
        if (!reminderModal.show) return null
        return (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 animate-in fade-in duration-300">
                <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setReminderModal({ show: false, mode: 'add', reminder: null })} />
                <div className="bg-white dark:bg-dark-card w-full max-w-md rounded-[2.5rem] p-10 shadow-2xl relative z-10 animate-in zoom-in-95 duration-300 border border-slate-100 dark:border-slate-800">
                    <h3 className="text-2xl font-black text-slate-900 dark:text-dark-text-main mb-6 tracking-tight">
                        {reminderModal.mode === 'add' ? 'Add New Reminder' : 'Edit Reminder'}
                    </h3>
                    {formError && <div className="mb-6 p-4 bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 rounded-2xl text-sm font-bold border border-rose-100 dark:border-rose-900/30 flex items-center">{formError}</div>}
                    <form onSubmit={handleSaveReminder} className="space-y-6">
                        <div className="space-y-2">
                            <label className="text-xs font-black text-slate-500 dark:text-dark-text-muted uppercase tracking-widest ml-1">Event Title</label>
                            <input
                                name="title"
                                defaultValue={reminderModal.reminder?.title}
                                placeholder="e.g. Final Exam, Assignment 1"
                                className="w-full px-6 py-4 bg-slate-50 dark:bg-dark-bg border border-slate-100 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-dark-text-main font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                                required
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-xs font-black text-slate-500 dark:text-dark-text-muted uppercase tracking-widest ml-1">Due Date</label>
                                <input
                                    name="dueDate"
                                    defaultValue={reminderModal.reminder?.dueDate}
                                    placeholder="e.g. Oct 25"
                                    className="w-full px-6 py-4 bg-slate-50 dark:bg-dark-bg border border-slate-100 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-dark-text-main font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                                    required
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs font-black text-slate-500 dark:text-dark-text-muted uppercase tracking-widest ml-1">Priority</label>
                                <select
                                    name="priority"
                                    defaultValue={reminderModal.reminder?.priority || 'Medium'}
                                    className="w-full px-6 py-4 bg-slate-50 dark:bg-dark-bg border border-slate-100 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-dark-text-main font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all appearance-none"
                                >
                                    <option value="High">High</option>
                                    <option value="Medium">Medium</option>
                                    <option value="Low">Low</option>
                                </select>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs font-black text-slate-500 dark:text-dark-text-muted uppercase tracking-widest ml-1">Subject / Category</label>
                            <input
                                name="subject"
                                defaultValue={reminderModal.reminder?.subject}
                                placeholder="e.g. CS101, Personal"
                                className="w-full px-6 py-4 bg-slate-50 dark:bg-dark-bg border border-slate-100 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-dark-text-main font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                                required
                            />
                        </div>
                        <div className="flex gap-4 pt-4">
                            <button
                                type="button"
                                onClick={() => setReminderModal({ show: false, mode: 'add', reminder: null })}
                                className="flex-1 px-6 py-4 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-dark-text-muted font-black uppercase text-[10px] tracking-widest rounded-2xl hover:bg-slate-200 transition-all"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="flex-1 px-6 py-4 bg-indigo-600 dark:bg-dark-accent text-white font-black uppercase text-[10px] tracking-widest rounded-2xl hover:bg-indigo-700 shadow-lg shadow-indigo-100 transition-all"
                            >
                                {reminderModal.mode === 'add' ? 'Create Reminder' : 'Update Reminder'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        )
    }

    const renderRatingModal = () => {
        if (!ratingModal.show) return null
        return (
            <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[250] flex items-center justify-center p-4">
                <div className="bg-white dark:bg-dark-card rounded-[2.5rem] p-8 max-w-md w-full shadow-2xl animate-in zoom-in-95 duration-300 border border-slate-100 dark:border-slate-800 relative flex flex-col max-h-[90vh]">
                    <div className="text-center mb-6">
                        <div className="w-14 h-14 bg-amber-100 dark:bg-amber-900/20 rounded-2xl flex items-center justify-center mx-auto mb-4">
                            <Star className="w-7 h-7 text-amber-500 fill-amber-500" />
                        </div>
                        <h3 className="text-xl font-black text-gray-900 dark:text-dark-text-main mb-1">Rate & Review</h3>
                        <p className="text-gray-500 dark:text-dark-text-muted text-xs truncate px-4">{ratingModal.title}</p>
                    </div>

                    {/* Review Feed */}
                    <div className="flex-1 overflow-y-auto mb-6 space-y-3 no-scrollbar pr-1">
                        {ratingModal.comments && ratingModal.comments.length > 0 ? (
                            ratingModal.comments.slice().reverse().map((rev, idx) => (
                                <div key={idx} className="bg-slate-50 dark:bg-dark-bg p-3 rounded-2xl border border-slate-100 dark:border-slate-800">
                                    <div className="flex items-center justify-between mb-1.5">
                                        <span className="text-[11px] font-black text-indigo-600 dark:text-dark-accent">{rev.userName}</span>
                                        <div className="flex items-center gap-1">
                                            <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400" />
                                            <span className="text-[10px] font-bold text-gray-600 dark:text-dark-text-muted">{rev.rating || 'N/A'}</span>
                                        </div>
                                    </div>
                                    <p className="text-xs text-gray-600 dark:text-dark-text-muted italic">"{rev.text}"</p>
                                </div>
                            ))
                        ) : (
                            <div className="py-8 text-center bg-slate-50/50 dark:bg-dark-bg/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                                <MessageSquare className="w-8 h-8 mx-auto mb-2 text-slate-200 dark:text-slate-800" />
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">No reviews yet</p>
                            </div>
                        )}
                    </div>

                    <div className="bg-slate-50 dark:bg-dark-bg p-6 rounded-3xl border border-slate-100 dark:border-slate-800 space-y-4">
                        <div className="flex justify-center gap-1.5">
                            {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                    key={star}
                                    onMouseEnter={() => setHoveredStar(star)}
                                    onMouseLeave={() => setHoveredStar(0)}
                                    onClick={() => handleRatingSubmit(star)}
                                    className="group p-1.5 hover:scale-110 transition-transform"
                                >
                                    <Star className={`w-7 h-7 ${star <= (hoveredStar || 0) ? 'text-amber-400 fill-amber-400' : 'text-slate-200 dark:text-slate-700'} transition-all duration-300`} />
                                </button>
                            ))}
                        </div>
                        
                        <textarea
                            placeholder="Write a quick comment to submit..."
                            value={ratingModal.comment}
                            onChange={(e) => setRatingModal(prev => ({ ...prev, comment: e.target.value }))}
                            className="w-full p-4 bg-white dark:bg-dark-card border border-slate-100 dark:border-slate-800 rounded-2xl text-xs font-medium focus:ring-2 focus:ring-indigo-500/20 outline-none resize-none transition-all placeholder:text-slate-300 dark:placeholder:text-slate-700"
                            rows={2}
                        />
                        <p className="text-[9px] text-center text-slate-400 font-bold uppercase tracking-widest">Select stars to submit</p>
                    </div>

                    <button
                        onClick={() => setRatingModal({ show: false, type: null, id: null, title: '', rating: 0, reviews: 0, comment: '', comments: [] })}
                        className="mt-4 py-3 text-slate-400 dark:text-dark-text-muted font-bold text-sm hover:bg-slate-50 dark:hover:bg-dark-bg rounded-2xl transition-all"
                    >
                        Maybe Later
                    </button>
                </div>
            </div>
        )
    }

    const renderEditModal = () => {
        if (!editModal.show) return null
        return (
            <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[150] flex items-center justify-center p-4">
                <div className="bg-white dark:bg-dark-card rounded-[2.5rem] p-10 max-w-lg w-full shadow-2xl animate-in zoom-in-95 duration-300 border border-slate-100 dark:border-slate-800 relative max-h-[90vh] overflow-y-auto no-scrollbar">
                    <h3 className="text-2xl font-black text-gray-900 dark:text-dark-text-main mb-2">Edit Material</h3>
                    <p className="text-gray-500 dark:text-dark-text-muted mb-8 text-sm">Update the title, description, or cover image of this resource.</p>
                    {formError && <div className="mb-6 p-4 bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 rounded-2xl text-sm font-bold border border-rose-100 dark:border-rose-900/30 flex items-center">{formError}</div>}
                    <form onSubmit={handleEditSubmit} className="space-y-6">
                        <div>
                            <label className="block text-xs font-black uppercase tracking-widest text-slate-400 dark:text-dark-text-muted/60 mb-2">Title</label>
                            <input name="title" required defaultValue={editModal.material.title} className="w-full p-4 bg-slate-50 dark:bg-dark-bg border border-slate-100 dark:border-slate-800 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-semibold text-slate-900 dark:text-dark-text-main" />
                        </div>
                        <div>
                            <label className="block text-xs font-black uppercase tracking-widest text-slate-400 dark:text-dark-text-muted/60 mb-2">Description</label>
                            <textarea name="description" defaultValue={editModal.material.description} className="w-full p-4 bg-slate-50 dark:bg-dark-bg border border-slate-100 dark:border-slate-800 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-semibold text-slate-900 dark:text-dark-text-main" rows={3}></textarea>
                        </div>
                        <div>
                            <label className="block text-xs font-black uppercase tracking-widest text-slate-400 dark:text-dark-text-muted/60 mb-2">Change Image <span className="text-slate-300 dark:text-slate-600 normal-case font-medium tracking-normal">(optional)</span></label>
                            {(editModalImage || editModal.material.imageUrl) ? (
                                <div className="relative w-full h-36 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 mb-0">
                                    <img src={editModalImage ? URL.createObjectURL(editModalImage) : editModal.material.imageUrl} alt="preview" className="w-full h-full object-cover" />
                                    <label className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity cursor-pointer">
                                        <div className="bg-white dark:bg-dark-card text-slate-900 dark:text-dark-text-main px-4 py-2 rounded-xl text-xs font-bold">Change Image</div>
                                        <input type="file" className="hidden" accept="image/*" onChange={(e) => setEditModalImage(e.target.files?.[0] || null)} />
                                    </label>
                                </div>
                            ) : (
                                <label className="flex items-center gap-4 p-4 border-2 border-dashed rounded-2xl cursor-pointer transition-all bg-slate-50 dark:bg-dark-bg border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-dark-accent hover:bg-indigo-50/40 dark:hover:bg-dark-accent/5">
                                    <div className="w-10 h-10 bg-indigo-100 dark:bg-indigo-900/30 rounded-xl flex items-center justify-center shrink-0">
                                        <GraduationCap className="w-5 h-5 text-indigo-500 dark:text-dark-accent" />
                                    </div>
                                    <div>
                                        <p className="font-bold text-slate-700 dark:text-dark-text-main text-sm">Click to attach new image</p>
                                        <p className="text-[10px] text-slate-400 dark:text-dark-text-muted/60 mt-0.5">JPG, PNG, WEBP — max 10MB</p>
                                    </div>
                                    <input type="file" className="hidden" accept="image/*" onChange={(e) => setEditModalImage(e.target.files?.[0] || null)} />
                                </label>
                            )}
                        </div>
                        <div className="flex gap-4 pt-4">
                            <button type="button" onClick={() => { setEditModalImage(null); setEditModal({ show: false, type: null, material: null }); setFormError('') }} className="flex-1 py-4 text-slate-500 dark:text-dark-text-muted font-bold hover:bg-slate-50 dark:hover:bg-dark-bg rounded-2xl transition-all">Cancel</button>
                            <button type="submit" disabled={isSubmitting} className={`flex-1 py-4 text-white font-bold rounded-2xl transition-all shadow-lg ${isSubmitting ? 'bg-indigo-400' : 'bg-indigo-600 hover:bg-indigo-700 dark:bg-dark-accent dark:hover:bg-indigo-600 shadow-indigo-100'}`}>
                                {isSubmitting ? 'Saving...' : 'Save Changes'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        )
    }

    const renderAuthModal = () => {
        if (!showAuthModal) return null
        return (
            <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[300] flex items-center justify-center p-4 animate-in fade-in duration-300">
                <div className="bg-white rounded-[3rem] p-10 max-w-md w-full shadow-2xl border border-white/20 relative overflow-hidden transform animate-in zoom-in-95 duration-500">
                    {/* Decorative elements */}
                    <div className="absolute -top-10 -right-10 w-32 h-32 bg-indigo-50 rounded-full opacity-50 blur-2xl" />
                    <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-purple-50 rounded-full opacity-50 blur-2xl" />

                    <div className="relative">
                        <div className="w-20 h-20 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-[2rem] flex items-center justify-center mx-auto mb-8 shadow-xl shadow-indigo-100 ring-8 ring-indigo-50">
                            <Lock className="w-10 h-10 text-white" />
                        </div>

                        <h3 className="text-3xl font-black text-slate-900 text-center mb-4 tracking-tight leading-tight">
                            Sign In Mandatory
                        </h3>

                        <p className="text-slate-500 dark:text-dark-text-muted text-center mb-10 font-medium leading-relaxed">
                            To join this group and access premium study materials, you need to be logged into your account.
                        </p>

                        <div className="space-y-4">
                            <button
                                onClick={() => navigate('/login')}
                                className="w-full py-4 bg-indigo-600 dark:bg-dark-accent text-white font-black rounded-2xl hover:bg-indigo-700 dark:hover:bg-indigo-600 hover:shadow-xl hover:-translate-y-0.5 transition-all active:scale-95 shadow-lg shadow-indigo-100 dark:shadow-none"
                            >
                                Sign In Now
                            </button>

                            <button
                                onClick={() => navigate('/signup')}
                                className="w-full py-4 bg-white dark:bg-dark-card border-2 border-slate-100 dark:border-slate-800 text-slate-700 dark:text-dark-text-main font-bold rounded-2xl hover:bg-slate-50 dark:hover:bg-dark-bg hover:border-slate-200 dark:hover:border-slate-700 transition-all active:scale-95"
                            >
                                Create an Account
                            </button>

                            <button
                                onClick={() => setShowAuthModal(false)}
                                className="w-full py-2 text-slate-400 dark:text-dark-text-muted/60 font-bold hover:text-slate-600 dark:hover:text-dark-text-main transition-colors text-sm"
                            >
                                Maybe Later
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        )
    }

    const renderSummaryModal = () => {
        if (!summaryModal.show) return null;
        return (
            <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[400] flex items-center justify-center p-4 animate-in fade-in duration-300">
                <div className="bg-white dark:bg-dark-card rounded-[3rem] p-10 max-w-2xl w-full shadow-2xl border border-white/20 dark:border-slate-800 relative overflow-hidden transform animate-in zoom-in-95 duration-500 max-h-[85vh] flex flex-col">
                    <div className="absolute -top-10 -right-10 w-32 h-32 bg-amber-50 dark:bg-amber-900/10 rounded-full opacity-50 blur-2xl" />
                    <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-indigo-50 dark:bg-indigo-900/10 rounded-full opacity-50 blur-2xl" />

                    <div className="relative flex-1 flex flex-col min-h-0">
                        <div className="flex items-center justify-between mb-8">
                            <div className="flex items-center gap-4">
                                <div className="w-14 h-14 bg-gradient-to-br from-amber-400 to-orange-500 rounded-2xl flex items-center justify-center shadow-lg shadow-amber-100 dark:shadow-none">
                                    <Sparkles className="w-7 h-7 text-white" />
                                </div>
                                <div>
                                    <h3 className="text-2xl font-black text-slate-900 dark:text-dark-text-main tracking-tight">AI Study Summary</h3>
                                    <p className="text-slate-400 dark:text-dark-text-muted text-xs font-bold uppercase tracking-widest">Powered by Gemini AI</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setSummaryModal({ show: false, material: null, summary: '', loading: false, error: '' })}
                                className="w-10 h-10 bg-slate-50 dark:bg-dark-bg border border-slate-100 dark:border-slate-800 rounded-xl flex items-center justify-center text-slate-400 dark:text-dark-text-muted hover:text-rose-500 transition-all font-bold"
                            >✕</button>
                        </div>

                        <div className="flex-1 overflow-y-auto pr-2 no-scrollbar">
                            {summaryModal.loading ? (
                                <div className="flex flex-col items-center justify-center py-20 space-y-6">
                                    <div className="relative">
                                        <Brain className="w-16 h-16 text-indigo-400 dark:text-dark-accent animate-pulse" />
                                        <Sparkles className="absolute -top-2 -right-2 w-6 h-6 text-amber-400 animate-bounce" />
                                    </div>
                                    <div className="text-center">
                                        <p className="text-slate-900 dark:text-dark-text-main font-black text-lg">Analyzing Document...</p>
                                        <p className="text-slate-400 dark:text-dark-text-muted text-sm font-medium">Gemini is extracting key concepts for you</p>
                                    </div>
                                </div>
                            ) : summaryModal.error ? (
                                <div className="p-8 bg-rose-50 dark:bg-rose-900/20 border-2 border-dashed border-rose-100 dark:border-rose-900/30 rounded-[2.5rem] text-center">
                                    <div className="w-16 h-16 bg-white dark:bg-dark-card rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-sm">
                                        <Lock className="w-8 h-8 text-rose-500" />
                                    </div>
                                    <h4 className="text-rose-900 dark:text-rose-400 font-black mb-2 px-4 leading-tight">{summaryModal.error}</h4>
                                    <p className="text-rose-600/70 dark:text-rose-400/60 text-sm font-medium mb-6">Please check your backend .env file</p>
                                    <button
                                        onClick={() => setSummaryModal({ ...summaryModal, show: false })}
                                        className="px-8 py-3 bg-white dark:bg-dark-card text-rose-600 dark:text-rose-400 font-bold rounded-2xl shadow-sm hover:shadow-md transition-all active:scale-95 border border-rose-100 dark:border-rose-800"
                                    >Got it</button>
                                </div>
                            ) : (
                                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
                                    <div className="p-6 bg-slate-50 dark:bg-dark-bg border border-slate-100 dark:border-slate-800 rounded-3xl">
                                        <h4 className="text-sm font-black text-slate-400 dark:text-dark-text-muted/60 uppercase tracking-widest mb-3 flex items-center gap-2">
                                            <FileText className="w-4 h-4" /> Source: {summaryModal.material?.title}
                                        </h4>
                                        <div className="prose prose-slate dark:prose-invert max-w-none prose-p:text-slate-600 dark:prose-p:text-dark-text-muted prose-li:text-slate-600 dark:prose-li:text-dark-text-muted prose-strong:text-indigo-600 dark:prose-strong:text-dark-accent prose-headings:text-slate-900 dark:prose-headings:text-dark-text-main">
                                            <div className="whitespace-pre-line text-slate-800 dark:text-dark-text-main leading-relaxed font-medium">
                                                {summaryModal.summary}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-4 p-4 bg-indigo-50/50 dark:bg-dark-accent/10 border border-indigo-100 dark:border-dark-accent/20 rounded-2xl">
                                        <div className="w-10 h-10 bg-indigo-100 dark:bg-dark-accent/20 rounded-xl flex items-center justify-center shrink-0">
                                            <Award className="w-5 h-5 text-indigo-600 dark:text-dark-accent" />
                                        </div>
                                        <p className="text-xs text-indigo-700 dark:text-dark-accent/80 font-medium leading-relaxed">
                                            Summary generated using state-of-the-art AI. Always cross-reference with your original materials for final exam preparation.
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="pt-8 mt-4 border-t border-slate-100 dark:border-slate-800 flex gap-4">
                            {!summaryModal.loading && !summaryModal.error && (
                                <button
                                    onClick={() => {
                                        const blob = new Blob([summaryModal.summary], { type: 'text/plain' });
                                        const url = URL.createObjectURL(blob);
                                        const a = document.createElement('a');
                                        a.href = url;
                                        a.download = `${summaryModal.material?.title}_Summary.txt`;
                                        a.click();
                                    }}
                                    className="flex-1 py-4 bg-slate-900 dark:bg-dark-accent text-white font-black rounded-2xl hover:bg-slate-800 dark:hover:bg-indigo-600 transition-all shadow-xl shadow-slate-200 dark:shadow-none active:scale-95 flex items-center justify-center gap-3"
                                >
                                    <Download className="w-5 h-5" /> Export Summary
                                </button>
                            )}
                            <button
                                onClick={() => setSummaryModal({ show: false, material: null, summary: '', loading: false, error: '' })}
                                className={`${(!summaryModal.loading && !summaryModal.error) ? 'w-24' : 'flex-1'} py-4 bg-slate-100 dark:bg-dark-bg text-slate-600 dark:text-dark-text-muted font-bold rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-800 transition-all active:scale-95`}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    const renderGroupContent = () => {
        const materials = sortedMaterials
        const isJoined = joinedGroups.includes(selectedGroup)

        if (!currentGroupData) {
            return (
                <div className="flex flex-col items-center justify-center p-20 text-center animate-pulse">
                    <div className="w-16 h-16 bg-slate-100 rounded-2xl mb-4" />
                    <p className="text-slate-400 font-bold uppercase text-xs tracking-widest">Loading Group Data...</p>
                </div>
            )
        }

        if (!isJoined) {
            return (
                <div className="text-center p-12 bg-white/80 dark:bg-dark-card/80 backdrop-blur-xl border border-white/50 dark:border-slate-800 rounded-[3rem] shadow-2xl max-w-2xl w-full animate-in zoom-in-95 duration-500">
                    <div className="w-24 h-24 bg-indigo-100 dark:bg-dark-accent/10 rounded-full flex items-center justify-center mx-auto mb-8 animate-bounce">
                        <Users className="w-12 h-12 text-indigo-600 dark:text-dark-accent" />
                    </div>
                    <h2 className="text-3xl font-bold text-gray-900 dark:text-dark-text-main mb-4">Join {currentGroupData.name}</h2>
                    <p className="text-gray-500 dark:text-dark-text-muted mb-8">You need to be part of this micro-group to access the shared notes, past papers, and video tutorials.</p>
                    <button
                        onClick={() => handleJoinGroup(selectedGroup)}
                        className="px-10 py-4 bg-indigo-600 dark:bg-dark-accent text-white font-bold rounded-2xl hover:bg-indigo-700 hover:shadow-xl hover:-translate-y-1 transition-all active:scale-95 shadow-lg shadow-indigo-200 dark:shadow-none"
                    >
                        Join This Group
                    </button>
                </div>
            )
        }

        const TABS = [
            { id: 'notes', label: 'Notes', icon: <FileText className="w-4 h-4" />, color: 'indigo' },
            { id: 'papers', label: 'Pass Papers', icon: <Book className="w-4 h-4" />, color: 'purple' },
            { id: 'videos', label: 'Videos', icon: <Play className="w-4 h-4" />, color: 'indigo' },
        ]

        const tabColorMap = {
            indigo: { active: 'bg-indigo-600 text-white shadow-indigo-200', inactive: 'text-indigo-600 bg-indigo-50 hover:bg-indigo-100', icon: 'bg-indigo-100 text-indigo-500' },
            purple: { active: 'bg-purple-600 text-white shadow-purple-200', inactive: 'text-purple-600 bg-purple-50 hover:bg-purple-100', icon: 'bg-purple-100 text-purple-500' },
            rose: { active: 'bg-rose-600 text-white shadow-rose-200', inactive: 'text-rose-600 bg-rose-50 hover:bg-rose-100', icon: 'bg-rose-100 text-rose-500' },
            violet: { active: 'bg-violet-600 text-white shadow-violet-200', inactive: 'text-violet-600 bg-violet-50 hover:bg-violet-100', icon: 'bg-violet-100 text-violet-500' },
        }

        return (
            <div className="w-full max-w-6xl space-y-8 animate-in fade-in duration-700">
                {/* Group Header */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <h2 className="text-3xl font-black text-gray-900 dark:text-dark-text-main">{currentGroupData.name}</h2>
                        <p className="text-gray-500 dark:text-dark-text-muted">Resource Library &amp; Collaborative Learning</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <span className="px-4 py-2.5 bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-400 rounded-2xl text-sm font-bold flex items-center gap-2 border border-green-200 dark:border-green-900/30 shadow-sm">
                            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                            Active Member
                        </span>
                    </div>
                </div>

                {/* ===== TAB BAR ===== */}
                <div className="flex items-center gap-2 p-1.5 bg-slate-100 dark:bg-dark-card rounded-2xl w-full overflow-x-auto border dark:border-slate-800">
                    {TABS.map(tab => {
                        const isActive = activeTab === tab.id
                        const colors = tabColorMap[tab.color]
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all flex-shrink-0 ${isActive ? `${colors.active} shadow-lg dark:shadow-none` : `${colors.inactive} dark:bg-slate-800/50 dark:text-dark-text-muted dark:hover:bg-slate-800`}`}
                            >
                                {tab.cloneElement ? tab.icon : tab.icon}
                                {tab.label}
                            </button>
                        )
                    })}
                </div>

                {/* ===== TAB CONTENT ===== */}

                {/* NOTES TAB */}
                {activeTab === 'notes' && (
                    <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
                        <div className="flex items-center justify-between mb-6">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 bg-indigo-100 dark:bg-dark-accent/10 rounded-xl flex items-center justify-center">
                                    <FileText className="w-5 h-5 text-indigo-500 dark:text-dark-accent" />
                                </div>
                                <h3 className="text-2xl font-black text-gray-900 dark:text-dark-text-main">Top Rated Notes</h3>
                            </div>
                            <button
                                onClick={() => setAddModal({ show: true, type: 'notes' })}
                                className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 dark:bg-dark-accent text-white rounded-2xl text-sm font-bold hover:bg-indigo-700 dark:hover:bg-indigo-600 transition-all shadow-md shadow-indigo-200 dark:shadow-none"
                            >
                                <Plus className="w-4 h-4" /> Add Note
                            </button>
                        </div>
                        {Object.values(bookmarkState).some(b => b.bookmarked) && (
                            <div className="mb-6">
                                <div className="flex items-center gap-2 mb-3">
                                    <Bookmark className="w-4 h-4 text-indigo-500 dark:text-dark-accent fill-indigo-500 dark:fill-dark-accent" />
                                    <span className="text-xs font-black uppercase tracking-widest text-indigo-500 dark:text-dark-accent">
                                        My Bookmarks ({Object.values(bookmarkState).filter(b => b.bookmarked).length})
                                    </span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                                    {materials.notes.filter(n => bookmarkState[n.id]?.bookmarked).map((note) => (
                                        <div key={`bm-${note.id}`} className="bg-indigo-50 dark:bg-dark-accent/10 rounded-3xl border-2 border-indigo-100 dark:border-dark-accent/20 shadow-sm relative overflow-hidden ring-2 ring-indigo-200 dark:ring-dark-accent/30">
                                            <div className="absolute top-3 left-3 z-20">
                                                <span className="inline-flex items-center gap-1 px-2 py-1 bg-indigo-600 dark:bg-dark-accent text-white rounded-lg text-[9px] font-black uppercase tracking-widest shadow">
                                                    <Bookmark className="w-2.5 h-2.5 fill-white" /> Saved
                                                </span>
                                            </div>
                                            {note.imageUrl ? (
                                                <div className="w-full h-28 overflow-hidden rounded-t-3xl">
                                                    <img src={note.imageUrl} alt={note.title} className="w-full h-full object-cover" />
                                                </div>
                                            ) : (
                                                <div className="w-full h-20 bg-gradient-to-br from-indigo-100 via-indigo-50 to-violet-50 dark:from-slate-800 dark:via-slate-700 dark:to-slate-800 rounded-t-3xl flex items-center justify-center">
                                                    <FileText className="w-7 h-7 text-indigo-300 dark:text-dark-accent/40" />
                                                </div>
                                            )}
                                            <div className="p-4">
                                                <h4 className="font-bold text-gray-900 dark:text-dark-text-main mb-1 text-sm">{note.title}</h4>
                                                <p className="text-xs text-gray-400 dark:text-dark-text-muted mb-3">Authored by {note.author}</p>
                                                <div className="flex items-center gap-2">
                                                    <button onClick={() => handleBookmark(note.id)} className="p-2 bg-indigo-600 dark:bg-dark-accent text-white rounded-xl hover:bg-rose-500 transition-all" title="Remove bookmark">
                                                        <Bookmark className="w-3.5 h-3.5 fill-white" />
                                                    </button>
                                                    {note.fileUrl && <a href={note.fileUrl} download={note.fileName || 'note'} className="flex-1 px-3 py-2 bg-white dark:bg-dark-card text-indigo-600 dark:text-dark-accent font-bold text-[10px] rounded-xl hover:bg-indigo-600 dark:hover:bg-dark-accent hover:text-white transition-all text-center border border-indigo-100 dark:border-slate-800">Download</a>}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div className="mt-4 border-b border-slate-100 dark:border-slate-800" />
                                <p className="text-xs text-slate-400 dark:text-dark-text-muted/60 font-medium mt-3 mb-5">All Notes</p>
                            </div>
                        )}
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                            {materials.notes.map((note, idx) => (
                                <div key={note.id} className={`bg-white dark:bg-dark-card rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm hover:shadow-xl transition-all relative overflow-hidden group/card ${idx === 0 ? 'ring-2 ring-indigo-50 dark:ring-dark-accent/20' : ''}`}>
                                    {(!note.isDb || (userInfo && note.uploaderId === userInfo._id)) && (
                                        <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover/card:opacity-100 transition-opacity z-30">
                                            <button onClick={() => setEditModal({ show: true, type: 'notes', material: note })} className="p-2 bg-white/90 dark:bg-dark-card/90 backdrop-blur-sm rounded-xl border border-slate-100 dark:border-slate-800 text-slate-400 hover:text-indigo-600 dark:hover:text-dark-accent shadow-sm transition-all"><Pencil className="w-3.5 h-3.5" /></button>
                                            <button onClick={() => handleDeleteMaterial('notes', note.id)} className="p-2 bg-white/90 dark:bg-dark-card/90 backdrop-blur-sm rounded-xl border border-slate-100 dark:border-slate-800 text-slate-400 hover:text-rose-600 shadow-sm transition-all"><Trash2 className="w-3.5 h-3.5" /></button>
                                        </div>
                                    )}
                                    {idx === 0 && (
                                        <div className="absolute top-0 right-0 px-4 py-1.5 bg-gradient-to-r from-amber-400 to-orange-500 text-white text-[10px] font-black uppercase tracking-tighter rounded-bl-2xl flex items-center gap-1.5 shadow-lg z-20">
                                            <Award className="w-3.5 h-3.5" /> Best Choice
                                        </div>
                                    )}
                                    {/* Thumbnail image */}
                                    {note.imageUrl ? (
                                        <div className="w-full h-36 overflow-hidden rounded-t-3xl border-b dark:border-slate-800">
                                            <img src={note.imageUrl} alt={note.title} className="w-full h-full object-cover group-hover/card:scale-105 transition-transform duration-500" />
                                        </div>
                                    ) : (
                                        <div className="w-full h-24 bg-gradient-to-br from-indigo-50 via-slate-50 to-violet-50 dark:from-slate-800 dark:via-slate-700 dark:to-slate-800 rounded-t-3xl flex items-center justify-center border-b dark:border-slate-800">
                                            <FileText className="w-8 h-8 text-indigo-200 dark:text-dark-accent/30" />
                                        </div>
                                    )}
                                    <div className="p-5">
                                        {note.isTutorMaterial && (
                                            <div className="inline-flex items-center gap-1 mb-2 p-1 px-2 bg-slate-900 border dark:border-slate-700 text-white rounded-lg text-[8px] font-black uppercase tracking-widest shadow-md">
                                                <Award className="w-2.5 h-2.5 text-indigo-400" /> Tutor Post
                                            </div>
                                        )}
                                        <h4 className="font-bold text-gray-900 dark:text-dark-text-main mb-1">{note.title}</h4>
                                        <p className={`text-xs text-gray-400 dark:text-dark-text-muted ${note.description ? 'mb-2' : 'mb-4'}`}>Authored by {note.author}</p>
                                        {note.description && <p className="text-sm text-gray-500 dark:text-dark-text-muted/80 mb-4 line-clamp-2">{note.description}</p>}
                                        <div className="flex items-center justify-between mt-auto">
                                            <div className="flex items-center gap-2">
                                                {/* Live per-note bookmark count from DB — only for DB notes */}
                                                {note.isDb ? (
                                                    <>
                                                        <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-dark-bg px-3 py-1.5 rounded-xl border border-slate-100 dark:border-slate-800">
                                                            <Bookmark className={`w-4 h-4 transition-all duration-200 ${bookmarkState[note.id]?.bookmarked ? 'text-indigo-600 dark:text-dark-accent fill-indigo-600 dark:fill-dark-accent' : 'text-slate-300 dark:text-slate-700'}`} />
                                                            <span className="text-sm font-black text-gray-700 dark:text-dark-text-main">{bookmarkState[note.id]?.count ?? (note.bookmarks?.length || 0)}</span>
                                                        </div>
                                                        <button
                                                            onClick={() => handleBookmark(note.id)}
                                                            title={bookmarkState[note.id]?.bookmarked ? 'Remove bookmark' : 'Bookmark this note'}
                                                            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all active:scale-95 ${bookmarkState[note.id]?.bookmarked
                                                                ? 'bg-indigo-600 dark:bg-dark-accent text-white border-indigo-600 dark:border-dark-accent shadow-md shadow-indigo-100 dark:shadow-none'
                                                                : 'bg-slate-50 dark:bg-dark-bg text-slate-400 dark:text-dark-text-muted/60 border-slate-100 dark:border-slate-800 hover:bg-indigo-50 dark:hover:bg-dark-accent/10 hover:text-indigo-500 dark:hover:text-dark-accent hover:border-indigo-100 dark:hover:border-dark-accent/20'
                                                                }`}
                                                        >
                                                            <Bookmark className={`w-3.5 h-3.5 ${bookmarkState[note.id]?.bookmarked ? 'fill-white' : ''}`} />
                                                            {bookmarkState[note.id]?.bookmarked ? 'Saved' : 'Save'}
                                                        </button>
                                                    </>
                                                ) : (
                                                    <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-dark-bg px-3 py-1.5 rounded-xl border border-slate-100 dark:border-slate-800">
                                                        <Bookmark className="w-4 h-4 text-slate-200 dark:text-slate-800" />
                                                        <span className="text-sm font-black text-slate-300 dark:text-slate-700">—</span>
                                                    </div>
                                                )}
                                            </div>
                                            <div className="flex flex-col gap-2 w-full max-w-[120px]">
                                                {note.isDb && (
                                                    <button
                                                        onClick={() => handleSummarize(note)}
                                                        className="px-4 py-2 bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 font-bold text-[10px] rounded-xl hover:bg-amber-600 dark:hover:bg-amber-500 hover:text-white transition-all flex items-center justify-center gap-1.5"
                                                    >
                                                        <Sparkles className="w-3 h-3" /> Summarize
                                                    </button>
                                                )}
                                                {note.fileUrl ? (
                                                    <a href={note.fileUrl} download={note.fileName || 'note-document'} className="px-4 py-2 bg-indigo-50 dark:bg-dark-accent/10 text-indigo-600 dark:text-dark-accent font-bold text-[10px] rounded-xl hover:bg-indigo-600 dark:hover:bg-dark-accent hover:text-white transition-all text-center border dark:border-dark-accent/20">Download File</a>
                                                ) : (
                                                    <button className="px-4 py-2 bg-indigo-50 dark:bg-dark-accent/10 text-indigo-600 dark:text-dark-accent font-bold text-[10px] rounded-xl hover:bg-indigo-600 dark:hover:bg-dark-accent hover:text-white transition-all border dark:border-dark-accent/20">Read File</button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* PASS PAPERS TAB */}
                {activeTab === 'papers' && (
                    <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
                        <div className="flex items-center justify-between mb-6">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 bg-purple-100 dark:bg-purple-900/20 rounded-xl flex items-center justify-center">
                                    <Book className="w-5 h-5 text-purple-500 dark:text-purple-400" />
                                </div>
                                <h3 className="text-2xl font-black text-gray-900 dark:text-dark-text-main">Pass Papers</h3>
                            </div>
                            <button
                                onClick={() => setAddModal({ show: true, type: 'papers' })}
                                className="flex items-center gap-2 px-4 py-2.5 bg-purple-600 dark:bg-purple-500 text-white rounded-2xl text-sm font-bold hover:bg-purple-700 dark:hover:bg-purple-400 transition-all shadow-md shadow-purple-200 dark:shadow-none"
                            >
                                <Plus className="w-4 h-4" /> Add Paper
                            </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                            {materials.papers.map((paper) => (
                                <div key={paper.id} className="bg-white dark:bg-dark-card rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm hover:shadow-xl transition-all group/card relative overflow-hidden">
                                    {(!paper.isDb || (userInfo && paper.uploaderId === userInfo._id)) && (
                                        <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover/card:opacity-100 transition-opacity z-30">
                                            <button onClick={() => setEditModal({ show: true, type: 'papers', material: paper })} className="p-2 bg-white/90 dark:bg-dark-card/90 backdrop-blur-sm rounded-xl border border-slate-100 dark:border-slate-800 text-slate-400 hover:text-indigo-600 shadow-sm transition-all"><Pencil className="w-3.5 h-3.5" /></button>
                                            <button onClick={() => handleDeleteMaterial('papers', paper.id)} className="p-2 bg-white/90 dark:bg-dark-card/90 backdrop-blur-sm rounded-xl border border-slate-100 dark:border-slate-800 text-slate-400 hover:text-rose-600 shadow-sm transition-all"><Trash2 className="w-3.5 h-3.5" /></button>
                                        </div>
                                    )}
                                    {/* Thumbnail */}
                                    {paper.imageUrl ? (
                                        <div className="w-full h-36 overflow-hidden rounded-t-3xl border-b dark:border-slate-800">
                                            <img src={paper.imageUrl} alt={paper.title} className="w-full h-full object-cover group-hover/card:scale-105 transition-transform duration-500" />
                                        </div>
                                    ) : (
                                        <div className="w-full h-24 bg-gradient-to-br from-purple-50 via-slate-50 to-violet-50 dark:from-slate-800 dark:via-slate-700 dark:to-slate-800 rounded-t-3xl flex items-center justify-center border-b dark:border-slate-800">
                                            <Book className="w-8 h-8 text-purple-200 dark:text-purple-400/30" />
                                        </div>
                                    )}
                                    <div className="p-5">
                                        <div className="flex justify-between items-start mb-3">
                                            <h4 className="font-bold text-gray-900 dark:text-dark-text-main leading-tight pr-12">{paper.title}</h4>
                                            <span className="px-2.5 py-1 bg-slate-900 dark:bg-slate-800 border dark:border-slate-700 text-white rounded-lg text-[10px] font-black tracking-widest shrink-0">{paper.year}</span>
                                        </div>
                                        <div className="flex items-center justify-between mt-4">
                                            <div onClick={() => handleReviewClick('papers', paper.id, paper.title, paper.rating, paper.reviews)} className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 dark:bg-dark-bg rounded-xl border border-slate-100 dark:border-slate-800 cursor-pointer hover:bg-white dark:hover:bg-dark-card hover:shadow-md transition-all group/rating">
                                                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 group-hover/rating:scale-110 transition-transform" />
                                                <span className="text-sm font-bold text-gray-700 dark:text-dark-text-main">{Math.round(paper.rating)}</span>
                                                <div className="ml-2 p-1.5 text-slate-300 dark:text-slate-700 group-hover/rating:text-indigo-500"><ThumbsUp className="w-3.5 h-3.5" /></div>
                                            </div>
                                            <div className="flex flex-col gap-2 items-end">
                                                <button
                                                    onClick={() => handleDownload(paper.fileUrl, paper.fileName || `${paper.title}_${paper.year}.pdf`)}
                                                    className="p-3 bg-slate-100 dark:bg-dark-bg text-slate-800 dark:text-dark-text-main rounded-xl hover:bg-purple-600 dark:hover:bg-purple-500 hover:text-white transition-all active:scale-95 shadow-sm border dark:border-slate-800"
                                                >
                                                    <FileText className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* VIDEOS TAB */}
                {activeTab === 'videos' && (
                    <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
                        <div className="flex items-center justify-between mb-6">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 bg-indigo-100 dark:bg-dark-accent/10 rounded-xl flex items-center justify-center">
                                    <Play className="w-5 h-5 text-indigo-600 dark:text-dark-accent" />
                                </div>
                                <h3 className="text-2xl font-black text-gray-900 dark:text-dark-text-main">Video Lessons</h3>
                            </div>
                            <button
                                onClick={() => setAddModal({ show: true, type: 'videos' })}
                                className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 dark:bg-dark-accent text-white rounded-2xl text-sm font-bold hover:bg-indigo-700 dark:hover:bg-indigo-600 transition-all shadow-md shadow-indigo-200 dark:shadow-none"
                            >
                                <Plus className="w-4 h-4" /> Add Video
                            </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
                            {[...materials.videos]
                                .sort((a, b) => {
                                    const aB = bookmarkState[a.id]?.bookmarked ? 1 : 0;
                                    const bB = bookmarkState[b.id]?.bookmarked ? 1 : 0;
                                    return bB - aB;
                                })
                                .map((video) => {
                                    const vidBookmark = bookmarkState[video.id] || { bookmarked: false, count: 0 };
                                    const dbMat = dbStudyMaterials.find(m => m._id === video.id);
                                    const commentCount = dbMat?.comments?.length || 0;
                                    return (
                                        <div key={video.id} className="group/vid flex flex-col gap-4">
                                            {/* Video Thumbnail Container */}
                                            <div className="relative aspect-video bg-slate-900 dark:bg-dark-bg rounded-3xl overflow-hidden shadow-lg group-hover/vid:shadow-2xl group-hover/vid:-translate-y-1 transition-all duration-500 border dark:border-slate-800">
                                                {/* Edit/Delete controls */}
                                                {(!video.isDb || (userInfo && video.uploaderId === userInfo._id)) && (
                                                    <div className="absolute top-4 left-4 flex gap-2 opacity-0 group-hover/vid:opacity-100 transition-opacity z-30">
                                                        <button onClick={() => setEditModal({ show: true, type: 'videos', material: video })} className="p-2 bg-white/20 dark:bg-dark-card/60 backdrop-blur-xl rounded-xl border border-white/20 dark:border-slate-800 text-white hover:bg-white dark:hover:bg-dark-accent hover:text-indigo-600 transition-all"><Pencil className="w-3.5 h-3.5" /></button>
                                                        <button onClick={() => handleDeleteMaterial('videos', video.id)} className="p-2 bg-white/20 dark:bg-dark-card/60 backdrop-blur-xl rounded-xl border border-white/20 dark:border-slate-800 text-white hover:bg-rose-600 transition-all"><Trash2 className="w-3.5 h-3.5" /></button>
                                                    </div>
                                                )}

                                                {/* Dark gradient overlay */}
                                                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent z-10" />

                                                {/* Cover image if any */}
                                                {video.imageUrl && (
                                                    <img src={video.imageUrl} alt={video.title} className="absolute inset-0 w-full h-full object-cover opacity-80 group-hover/vid:scale-110 transition-transform duration-700" />
                                                )}

                                                {/* Play button — links to external URL */}
                                                <div
                                                    className="absolute inset-0 flex items-center justify-center z-20 opacity-0 group-hover/vid:opacity-100 transition-opacity"
                                                    onClick={() => video.link && window.open(video.link, '_blank', 'noopener,noreferrer')}
                                                >
                                                    <div className="w-16 h-16 bg-white/25 backdrop-blur-xl rounded-full flex items-center justify-center hover:scale-110 hover:bg-white/40 transition-transform cursor-pointer border border-white/40 shadow-xl">
                                                        <Play className="w-7 h-7 text-white fill-white ml-1" />
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Video Info Below Card */}
                                            <div className="px-1 space-y-3">
                                                <h4 className="text-slate-900 dark:text-dark-text-main font-black text-lg line-clamp-1 group-hover/vid:text-indigo-600 dark:group-hover/vid:text-dark-accent transition-colors uppercase tracking-tight">{video.title}</h4>

                                                <div className="flex flex-col gap-3">
                                                    <div className="flex items-center justify-between">
                                                        <button
                                                            onClick={() => setCommentsModal({ show: true, video: { ...video, comments: dbMat?.comments || [] }, newComment: '' })}
                                                            className="flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-dark-card hover:bg-indigo-50 dark:hover:bg-dark-accent/10 border border-slate-200 dark:border-slate-800 hover:border-indigo-200 dark:hover:border-dark-accent/20 rounded-xl text-slate-600 dark:text-dark-text-muted hover:text-indigo-600 dark:hover:text-dark-accent transition-all text-xs font-bold"
                                                        >
                                                            <MessageSquare className="w-3.5 h-3.5" />
                                                            {commentCount > 0 ? `${commentCount} Comments` : 'Add Comment'}
                                                        </button>
                                                    </div>

                                                    <div className="flex items-center gap-2">
                                                        <div className="flex items-center gap-2 bg-slate-100 dark:bg-dark-card px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800">
                                                            <Bookmark className={`w-4 h-4 transition-all duration-200 ${vidBookmark.bookmarked ? 'text-indigo-600 dark:text-dark-accent fill-indigo-600 dark:fill-dark-accent' : 'text-slate-400 dark:text-slate-700'}`} />
                                                            <span className="text-sm font-black text-slate-700 dark:text-dark-text-main">{vidBookmark.count}</span>
                                                        </div>
                                                        <button
                                                            onClick={() => handleBookmark(video.id)}
                                                            className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-xl border text-xs font-black transition-all active:scale-95 ${vidBookmark.bookmarked
                                                                ? 'bg-indigo-600 dark:bg-dark-accent text-white border-indigo-600 dark:border-dark-accent shadow-lg shadow-indigo-900/20 dark:shadow-none'
                                                                : 'bg-white dark:bg-dark-card text-slate-600 dark:text-dark-text-muted border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-dark-bg'
                                                                }`}
                                                        >
                                                            <Bookmark className={`w-4 h-4 ${vidBookmark.bookmarked ? 'fill-white' : ''}`} />
                                                            {vidBookmark.bookmarked ? 'Saved' : 'Save Video'}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                        </div>
                    </div>
                )}
            </div>
        )
    }


    const renderPersonalizedPanel = () => (
        <div className="w-full max-w-6xl space-y-20 mt-20 pb-20 border-t border-slate-200 dark:border-slate-800 pt-20">


            {/* Schedules & Deadlines Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
                <div className="space-y-8">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 bg-indigo-100 dark:bg-dark-accent/10 rounded-2xl flex items-center justify-center shadow-sm">
                            <Calendar className="w-6 h-6 text-indigo-600 dark:text-dark-accent" />
                        </div>
                        <h3 className="text-2xl font-black text-gray-900 dark:text-dark-text-main tracking-tight">Academic Schedule</h3>
                    </div>
                    <div className="grid grid-cols-1 gap-4">
                        {academicSchedules.map(item => (
                            <div key={item.id} className="p-5 bg-white dark:bg-dark-card border border-slate-100 dark:border-slate-800 rounded-[2rem] flex items-center justify-between shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-500 group">
                                <div className="flex items-center gap-5">
                                    <div className="w-16 h-16 bg-[#EEF2FF] dark:bg-dark-bg rounded-2xl flex flex-col items-center justify-center p-1 text-center transition-colors group-hover:bg-indigo-600 dark:group-hover:bg-dark-accent">
                                        <span className="text-[8px] font-black text-indigo-400 dark:text-dark-accent uppercase tracking-widest mb-0.5 group-hover:text-indigo-100 dark:group-hover:text-white">{item.month}</span>
                                        <span className="text-xl font-black text-[#5850EC] dark:text-dark-accent leading-tight group-hover:text-white">{item.date}</span>
                                    </div>
                                    <div>
                                        <h4 className="text-lg font-black text-slate-900 dark:text-dark-text-main mb-1">{item.title}</h4>
                                        <div className="flex items-center gap-2 text-slate-400 dark:text-dark-text-muted font-bold text-xs">
                                            <Clock className="w-3.5 h-3.5" />
                                            <span>{item.time} • {item.type}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="p-3.5 bg-slate-50 dark:bg-dark-bg rounded-xl group-hover:bg-[#5850EC] dark:group-hover:bg-dark-accent transition-all">
                                    <ChevronRight className="w-5 h-5 text-slate-300 dark:text-slate-700 group-hover:text-white" />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="space-y-6">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-rose-100 dark:bg-rose-900/20 rounded-xl flex items-center justify-center shadow-sm text-rose-600 dark:text-rose-400">
                                <Bell className="w-5 h-5 animate-swing" />
                            </div>
                            <h3 className="text-xl font-black text-gray-900 dark:text-dark-text-main tracking-tight">Active Reminders</h3>
                        </div>
                        <button
                            onClick={() => setReminderModal({ show: true, mode: 'add', reminder: null })}
                            className="p-3 bg-white dark:bg-dark-card border border-slate-100 dark:border-slate-800 rounded-xl text-indigo-600 dark:text-dark-accent hover:bg-indigo-600 dark:hover:bg-dark-accent hover:text-white transition-all shadow-sm group"
                        >
                            <Plus className="w-4 h-4 group-hover:rotate-90 transition-transform" />
                        </button>
                    </div>
                    <div className="space-y-3">
                        {localReminders.map(deadline => (
                            <div key={deadline._id || deadline.id} className="p-5 bg-pink-50/50 dark:bg-pink-900/10 border border-pink-100 dark:border-pink-900/30 rounded-[1.8rem] flex items-center justify-between relative overflow-hidden group shadow-sm hover:shadow-lg transition-all duration-300">
                                <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${deadline.priority === 'High' ? 'bg-rose-500' : 'bg-amber-500'}`} />
                                <div className="flex items-center gap-3 pl-2">
                                    <div className="w-10 h-10 bg-white dark:bg-dark-card rounded-xl flex items-center justify-center text-pink-600 dark:text-pink-400 shadow-sm shrink-0">
                                        <Bell className="w-5 h-5 pointer-events-none" />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2 mb-0.5">
                                            <h4 className="font-black text-slate-900 dark:text-dark-text-main leading-none text-sm">{deadline.title}</h4>
                                            <span className={`text-[7px] px-1.5 py-0.5 rounded-full font-black uppercase tracking-widest ${deadline.priority === 'High' ? 'bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400' : 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400'}`}>
                                                {deadline.priority}
                                            </span>
                                        </div>
                                        <p className="text-[10px] text-slate-500 dark:text-dark-text-muted font-bold uppercase tracking-tight">Due: {deadline.dueDate} • {deadline.subject}</p>
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => setReminderModal({ show: true, mode: 'edit', reminder: deadline })}
                                        className="p-2.5 bg-white dark:bg-dark-bg rounded-lg text-slate-400 dark:text-dark-text-muted hover:text-indigo-600 dark:hover:text-dark-accent transition-all opacity-0 group-hover:opacity-100 shadow-sm"
                                    >
                                        <Edit2 className="w-3 h-3" />
                                    </button>
                                    <button
                                        onClick={() => handleDeleteReminder(deadline._id || deadline.id)}
                                        className="p-2.5 bg-white dark:bg-dark-bg rounded-lg text-slate-400 dark:text-dark-text-muted hover:text-rose-600 transition-all opacity-0 group-hover:opacity-100 shadow-sm"
                                    >
                                        <Trash className="w-3 h-3" />
                                    </button>
                                </div>
                            </div>
                        ))}
                        {localReminders.length === 0 && (
                            <div className="p-10 border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-[1.8rem] text-center">
                                <p className="text-slate-300 dark:text-dark-text-muted/40 text-xs font-bold uppercase tracking-widest">No reminders set</p>
                            </div>
                        )}
                    </div>
                    <div className="p-8 bg-slate-100/50 dark:bg-dark-card/50 border border-dashed border-slate-200 dark:border-slate-800 rounded-[2.5rem] text-center">
                        <p className="text-slate-400 dark:text-dark-text-muted/60 text-sm font-medium">Notifications are automatically synced with your calendar.</p>
                    </div>
                </div>
            </div>
        </div>
    )


    const Breadcrumbs = () => (
        <div className="flex items-center gap-3 mb-10 text-xs font-black uppercase tracking-widest animate-in fade-in duration-300">
            <button onClick={() => updateParams({}, ['y', 's', 'sub', 'g'])} className="text-indigo-600 dark:text-dark-accent hover:text-indigo-800 dark:hover:text-indigo-400 transition-colors">Study Hub</button>
            {selectedYear && (
                <>
                    <ChevronRight className="w-3 h-3 text-slate-300 dark:text-dark-text-muted/40" />
                    <button onClick={() => updateParams({}, ['s', 'sub', 'g'])} className="text-indigo-600 dark:text-dark-accent hover:text-indigo-800 dark:hover:text-indigo-400 transition-colors">{currentYearData?.label}</button>
                </>
            )}
            {selectedSemester && (
                <>
                    <ChevronRight className="w-3 h-3 text-slate-300 dark:text-dark-text-muted/40" />
                    <button onClick={() => updateParams({}, ['sub', 'g'])} className="text-indigo-600 dark:text-dark-accent hover:text-indigo-800 dark:hover:text-indigo-400 transition-colors">{currentSemesterData?.label}</button>
                </>
            )}
            {selectedSubject && (
                <>
                    <ChevronRight className="w-3 h-3 text-slate-300 dark:text-dark-text-muted/40" />
                    <button onClick={() => updateParams({}, ['g'])} className="text-indigo-600 dark:text-dark-accent hover:text-indigo-800 dark:hover:text-indigo-400 transition-colors">{currentSubjectData?.name}</button>
                </>
            )}
            {selectedGroup && (
                <>
                    <ChevronRight className="w-3 h-3 text-slate-300 dark:text-dark-text-muted/40" />
                    <span className="text-indigo-400 dark:text-dark-accent/60">{currentGroupData?.name}</span>
                </>
            )}
        </div>
    )

    return (
        <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-dark-bg selection:bg-indigo-100 dark:selection:bg-dark-accent/30 transition-colors duration-500">
            {/* Spacer for transparent navbar area to retain exactly the same look */}
            <div className="h-20 w-full shrink-0"></div>

            {/* Main Content Area with requested Gradient */}
            <div className="flex-1 bg-gradient-to-br from-[#8ca0b3] via-[#cbdbe8] to-[#eaf2f7] dark:from-slate-900 dark:to-slate-800 flex flex-col items-center px-4 pt-12 pb-20 relative overflow-hidden">
            
            {/* Background elements scoped correctly */}
            <div className="absolute top-0 left-0 w-full h-full pointer-events-none border-0 bg-[radial-gradient(circle_at_20%_20%,rgba(99,102,241,0.02)_0%,transparent_50%),radial-gradient(circle_at_80%_80%,rgba(168,85,247,0.02)_0%,transparent_50%)] dark:bg-[radial-gradient(circle_at_20%_20%,rgba(59,130,246,0.05)_0%,transparent_50%),radial-gradient(circle_at_80%_80%,rgba(139,92,246,0.05)_0%,transparent_50%)]" />

            {/* Header section - transitions out as you dive deeper */}
            {(!selectedYear) && (
                <div className="text-center mb-20 max-w-4xl animate-in fade-in slide-in-from-top-4 duration-1000 relative">

                    <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-indigo-500 via-purple-500 to-rose-500 rounded-[2rem] shadow-xl shadow-indigo-500/30 dark:shadow-none mb-8 mx-auto relative group">
                        <div className="absolute inset-0 bg-white opacity-0 group-hover:opacity-20 rounded-[2rem] transition-opacity duration-300"></div>
                        <BookOpen className="w-10 h-10 text-white relative z-10" />
                    </div>

                    <h1 className="text-5xl md:text-7xl font-black text-transparent bg-clip-text bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 dark:from-dark-text-main dark:via-white dark:to-dark-text-main mb-6 tracking-tighter decoration-clone">
                        Your Study Hub
                    </h1>

                    <p className="text-lg md:text-xl text-slate-600 dark:text-dark-text-muted max-w-2xl mx-auto mb-10 font-medium leading-relaxed">
                        Access university-wide resources, collaborate in specialized micro-groups, and thrive with <span className="text-indigo-600 dark:text-dark-accent font-bold bg-indigo-50 dark:bg-dark-accent/10 px-2 py-0.5 rounded-lg border border-indigo-100 dark:border-dark-accent/20">AI-driven</span> academic support.
                    </p>


                </div>
            )}

            {(selectedYear) && <Breadcrumbs />}

            <div className="w-full flex flex-col items-center">
                {!selectedYear && renderYearSelection()}
                {selectedYear && !selectedSemester && renderSemesterSelection()}
                {selectedYear && selectedSemester && !selectedGroup && renderSubjectSelection()}
                {selectedGroup && renderGroupContent()}
            </div>

            {/* Add Material Modal */}
            {addModal.show && (
                <div className="fixed inset-0 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4">
                    <div className="bg-white dark:bg-dark-card rounded-[2.5rem] p-10 max-w-lg w-full shadow-2xl animate-in zoom-in-95 duration-300 border border-slate-100 dark:border-slate-800 relative max-h-[90vh] overflow-y-auto overflow-x-hidden no-scrollbar">
                        <h3 className="text-2xl font-black text-gray-900 dark:text-dark-text-main mb-2">
                            Add New {addModal.type === 'notes' ? 'Note' : addModal.type === 'videos' ? 'Video' : 'Paper'}
                        </h3>
                        <p className="text-gray-500 dark:text-dark-text-muted mb-6 text-sm">Share resources with your micro-group members.</p>
                        {formError && <div className="mb-6 p-4 bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 rounded-2xl text-sm font-bold border border-rose-100 dark:border-rose-900/30 flex items-center">{formError}</div>}
                        <form onSubmit={handleManualAddMaterial} className="space-y-5">
                            {(addModal.type === 'notes' || addModal.type === 'papers') && (
                                <div>
                                    <label className="block text-xs font-black uppercase tracking-widest text-slate-400 dark:text-dark-text-muted mb-2">Cover Image <span className="text-slate-300 dark:text-dark-text-muted/40 normal-case font-medium tracking-normal">(optional)</span></label>
                                    {addModalImage ? (
                                        <div className="relative w-full h-36 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 mb-0">
                                            <img src={URL.createObjectURL(addModalImage)} alt="preview" className="w-full h-full object-cover" />
                                            <button type="button" onClick={() => setAddModalImage(null)} className="absolute top-2 right-2 bg-black/50 text-white rounded-xl p-1.5 text-xs font-bold hover:bg-rose-600 transition-all">✕ Remove</button>
                                        </div>
                                    ) : (
                                        <label
                                            onDragOver={(e) => { e.preventDefault(); setDragOverImg(true) }}
                                            onDragLeave={() => setDragOverImg(false)}
                                            onDrop={(e) => { e.preventDefault(); setDragOverImg(false); setAddModalImage(e.dataTransfer.files?.[0] || null) }}
                                            className={`flex items-center gap-4 p-4 border-2 border-dashed rounded-2xl cursor-pointer transition-all group ${dragOverImg ? 'border-amber-400 bg-amber-50 dark:bg-amber-900/10' : 'bg-slate-50 dark:bg-dark-bg border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-dark-accent hover:bg-indigo-50/40 dark:hover:bg-dark-accent/5'}`}
                                        >
                                            <div className="w-10 h-10 bg-indigo-100 dark:bg-dark-accent/20 rounded-xl flex items-center justify-center shrink-0">
                                                <GraduationCap className="w-5 h-5 text-indigo-500 dark:text-dark-accent" />
                                            </div>
                                            <div>
                                                <p className="font-bold text-slate-700 dark:text-dark-text-main text-sm group-hover:text-indigo-700 dark:group-hover:text-dark-accent transition-colors">Drag & drop or Click to attach image</p>
                                                <p className="text-[10px] text-slate-400 dark:text-dark-text-muted mt-0.5">JPG, PNG, WEBP — max 10MB</p>
                                            </div>
                                            <input type="file" className="hidden" accept="image/*" onChange={(e) => setAddModalImage(e.target.files?.[0] || null)} />
                                        </label>
                                    )}
                                </div>
                            )}
                            <div>
                                <label className="block text-xs font-black uppercase tracking-widest text-slate-400 dark:text-dark-text-muted mb-2">Title</label>
                                <input name="title" required placeholder={`Enter ${addModal.type} title`} className="w-full p-4 bg-slate-50 dark:bg-dark-bg border border-slate-100 dark:border-slate-800 text-slate-900 dark:text-dark-text-main rounded-2xl focus:ring-2 focus:ring-indigo-500 dark:focus:ring-dark-accent outline-none transition-all font-semibold" />
                            </div>
                            <div>
                                <label className="block text-xs font-black uppercase tracking-widest text-slate-400 dark:text-dark-text-muted mb-2">Description</label>
                                <textarea name="description" placeholder={`Add a description for this ${addModal.type}`} className="w-full p-4 bg-slate-50 dark:bg-dark-bg border border-slate-100 dark:border-slate-800 text-slate-900 dark:text-dark-text-main rounded-2xl focus:ring-2 focus:ring-indigo-500 dark:focus:ring-dark-accent outline-none transition-all font-semibold" rows={3}></textarea>
                            </div>
                            <div>
                                <label className="block text-xs font-black uppercase tracking-widest text-slate-400 dark:text-dark-text-muted mb-2">
                                    {addModal.type === 'notes' ? 'Author Name' : addModal.type === 'videos' ? 'Video URL' : 'Academic Year'}
                                </label>
                                {addModal.type === 'notes' ? (
                                    <input
                                        name="extra"
                                        required
                                        value={userInfo?.name || ''}
                                        readOnly
                                        className="w-full p-4 bg-slate-100 dark:bg-dark-bg border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-dark-text-muted rounded-2xl font-semibold cursor-not-allowed outline-none select-none"
                                    />
                                ) : (
                                    <input
                                        name="extra"
                                        required
                                        placeholder={addModal.type === 'videos' ? 'https://...' : 'e.g. 2024'}
                                        className="w-full p-4 bg-slate-50 dark:bg-dark-bg border border-slate-100 dark:border-slate-800 text-slate-900 dark:text-dark-text-main rounded-2xl focus:ring-2 focus:ring-indigo-500 dark:focus:ring-dark-accent outline-none transition-all font-semibold"
                                    />
                                )}
                            </div>
                            {(addModal.type === 'notes' || addModal.type === 'papers') && (
                                <div>
                                    <label className="block text-xs font-black uppercase tracking-widest text-slate-400 dark:text-dark-text-muted mb-2">Upload Document <span className="text-slate-300 dark:text-dark-text-muted/40 normal-case font-medium tracking-normal">(optional)</span></label>
                                    <div
                                        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                                        onDragLeave={() => setDragOver(false)}
                                        onDrop={(e) => { e.preventDefault(); setDragOver(false); setAddModalFile(e.dataTransfer.files?.[0] || null) }}
                                        className={`flex items-center gap-4 p-4 border-2 border-dashed rounded-2xl cursor-pointer transition-all group ${dragOver ? 'border-indigo-400 dark:border-dark-accent bg-indigo-50 dark:bg-dark-accent/10' : 'bg-slate-50 dark:bg-dark-bg border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-dark-accent hover:bg-indigo-50/40 dark:hover:bg-dark-accent/5'}`}
                                        onClick={() => fileInputRef.current?.click()}
                                    >
                                        <div className="w-10 h-10 bg-indigo-100 dark:bg-dark-accent/20 rounded-xl flex items-center justify-center shrink-0 group-hover:bg-indigo-200 dark:group-hover:bg-dark-accent/30 transition-colors">
                                            <Upload className="w-5 h-5 text-indigo-500 dark:text-dark-accent" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            {addModalFile ? (
                                                <>
                                                    <p className="font-black text-indigo-700 dark:text-dark-accent text-sm truncate">{addModalFile.name}</p>
                                                    <p className="text-[10px] text-slate-400 dark:text-dark-text-muted mt-0.5">{(addModalFile.size / 1024).toFixed(1)} KB · Click to change</p>
                                                </>
                                            ) : (
                                                <>
                                                    <p className="font-bold text-slate-700 dark:text-dark-text-main text-sm group-hover:text-indigo-700 dark:group-hover:text-dark-accent transition-colors">Drag & drop or Click to attach file</p>
                                                    <p className="text-[10px] text-slate-400 dark:text-dark-text-muted mt-0.5">PDF, DOC, DOCX, PPT, XLS — max 10MB</p>
                                                </>
                                            )}
                                        </div>
                                        <input ref={fileInputRef} type="file" className="hidden" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt" onChange={(e) => setAddModalFile(e.target.files?.[0] || null)} />
                                    </div>
                                </div>
                            )}
                            <div className="flex gap-4 pt-4">
                                <button type="button" onClick={() => { setAddModalFile(null); setAddModalImage(null); setAddModal({ show: false, type: null }) }} className="flex-1 py-4 text-slate-500 dark:text-dark-text-muted font-bold hover:bg-slate-50 dark:hover:bg-dark-bg rounded-2xl transition-all">Cancel</button>
                                <button type="submit" disabled={isSubmitting} className={`flex-1 py-4 text-white font-bold rounded-2xl transition-all shadow-lg ${isSubmitting ? 'bg-indigo-400 dark:bg-dark-accent/40 cursor-not-allowed' : 'bg-indigo-600 dark:bg-dark-accent hover:bg-indigo-700 dark:hover:bg-indigo-600 shadow-indigo-100 dark:shadow-none'}`}>
                                    {isSubmitting ? 'Adding...' : 'Add to Group'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Personalized Section always visible or visible on main page */}
            {!selectedGroup && renderPersonalizedPanel()}

            {renderReminderModal()}
            {renderRatingModal()}
            {renderEditModal()}
            {renderAuthModal()}
            {renderSummaryModal()}

            {/* Video Comments Modal */}
            {commentsModal.show && commentsModal.video && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[200] flex items-end sm:items-center justify-center p-4">
                    <div className="bg-white dark:bg-dark-card w-full max-w-lg rounded-[2rem] shadow-2xl animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-300 overflow-hidden flex flex-col max-h-[85vh] border dark:border-slate-800">
                        {/* Header */}
                        <div className="flex items-center gap-3 p-6 border-b border-slate-100 dark:border-slate-800">
                            <div className="w-10 h-10 bg-rose-100 dark:bg-rose-900/20 rounded-2xl flex items-center justify-center shrink-0">
                                <MessageSquare className="w-5 h-5 text-rose-500 dark:text-rose-400" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <h3 className="text-lg font-black text-slate-900 dark:text-dark-text-main truncate">{commentsModal.video.title}</h3>
                                <p className="text-xs text-slate-400 dark:text-dark-text-muted font-medium">{commentsModal.video.comments?.length || 0} comment{(commentsModal.video.comments?.length || 0) !== 1 ? 's' : ''}</p>
                            </div>
                            <button
                                onClick={() => setCommentsModal({ show: false, video: null, newComment: '' })}
                                className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-100 dark:bg-dark-bg text-slate-500 dark:text-dark-text-muted hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors shrink-0 text-xl font-bold"
                            >×</button>
                        </div>
                        {/* Comments List */}
                        <div className="flex-1 overflow-y-auto p-6 space-y-4 no-scrollbar">
                            {(!commentsModal.video.comments || commentsModal.video.comments.length === 0) ? (
                                <div className="text-center py-10 text-slate-400 dark:text-dark-text-muted/40">
                                    <MessageSquare className="w-10 h-10 mx-auto mb-3 opacity-30" />
                                    <p className="font-semibold text-sm">No comments yet.</p>
                                    <p className="text-xs mt-1">Be the first to share your thoughts!</p>
                                </div>
                            ) : (
                                commentsModal.video.comments.map((c, i) => (
                                    <div key={i} className="flex gap-3">
                                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center text-white font-black text-sm shrink-0">
                                            {(c.userName || 'S').charAt(0).toUpperCase()}
                                        </div>
                                        <div className="flex-1 bg-slate-50 dark:bg-dark-bg rounded-2xl rounded-tl-sm px-4 py-3 border border-slate-100 dark:border-slate-800">
                                            <div className="flex items-center justify-between mb-1">
                                                <span className="text-xs font-black text-slate-700 dark:text-dark-text-main">{c.userName}</span>
                                                <span className="text-[10px] text-slate-400 dark:text-dark-text-muted/60">{new Date(c.createdAt).toLocaleDateString()}</span>
                                            </div>
                                            <p className="text-sm text-slate-600 dark:text-dark-text-muted leading-relaxed">{c.text}</p>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                        {/* Comment Input */}
                        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex gap-3 items-end bg-white dark:bg-dark-card">
                            <div className="flex-1 bg-slate-50 dark:bg-dark-bg rounded-2xl border border-slate-200 dark:border-slate-800 focus-within:border-indigo-400 dark:focus-within:border-dark-accent focus-within:ring-2 focus-within:ring-indigo-100 dark:focus-within:ring-dark-accent/10 transition-all px-4 py-3">
                                <textarea
                                    rows={2}
                                    placeholder="Add a comment..."
                                    value={commentsModal.newComment}
                                    onChange={(e) => setCommentsModal(prev => ({ ...prev, newComment: e.target.value }))}
                                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleCommentSubmit(); } }}
                                    className="w-full bg-transparent text-sm text-slate-800 dark:text-dark-text-main placeholder-slate-400 dark:placeholder-slate-600 resize-none focus:outline-none"
                                />
                            </div>
                            <button
                                onClick={handleCommentSubmit}
                                disabled={!commentsModal.newComment.trim()}
                                className="w-11 h-11 bg-indigo-600 dark:bg-dark-accent hover:bg-indigo-700 dark:hover:bg-indigo-600 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-700 text-white rounded-2xl flex items-center justify-center transition-all shrink-0 shadow-md"
                            >
                                <Play className="w-4 h-4 fill-current rotate-[-90deg]" />
                            </button>
                        </div>
                    </div>
                </div>
            )}


            <button
                onClick={() => {
                    if (selectedGroup) updateParams({}, ['g'])
                    else if (selectedSubject) updateParams({}, ['sub'])
                    else if (selectedSemester) updateParams({}, ['s'])
                    else if (selectedYear) updateParams({}, ['y'])
                    else navigate('/')
                }}
                className="fixed bottom-12 left-12 flex items-center gap-4 text-slate-900 dark:text-dark-text-main font-black hover:text-indigo-600 dark:hover:text-dark-accent transition-all group z-30"
            >
                <div className="w-14 h-14 rounded-[1.5rem] bg-white dark:bg-dark-card border border-slate-100 dark:border-slate-800 flex items-center justify-center group-hover:shadow-2xl group-hover:-translate-x-2 transition-all shadow-xl dark:shadow-none">
                    <ArrowLeft className="w-6 h-6" />
                </div>
                <span className="bg-white/50 dark:bg-dark-card/50 backdrop-blur-md px-4 py-2 rounded-xl text-xs uppercase tracking-[0.2em] border dark:border-slate-800">
                    {selectedGroup ? 'Back to Subject' : selectedSubject ? 'Back to Semester' : selectedSemester ? 'Back to Year' : selectedYear ? 'Back to Hub' : 'Dashboard'}
                </span>
            </button>
            </div>
        </div>
    )
}

export default StudyPage
