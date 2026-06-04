
let dbReady = false;
const dbCallbacks = [];
const API_URL = 'api/index.php';

function onDBReady(callback) {
    if (dbReady) {
        callback();
        return;
    }

    dbCallbacks.push(callback);
    setTimeout(function() {
        if (!dbReady) callback();
    }, 3000);
}

function finishDBReady() {
    dbReady = true;
    dbCallbacks.forEach(function(callback) { callback(); });
    dbCallbacks.length = 0;
}

function buildQuery(params) {
    const query = new URLSearchParams();
    Object.keys(params || {}).forEach(function(key) {
        if (params[key] !== undefined && params[key] !== null) {
            query.set(key, params[key]);
        }
    });
    return query.toString();
}

function apiRequest(action, data, params) {
    const xhr = new XMLHttpRequest();
    const query = buildQuery(Object.assign({ action: action }, params || {}));

    try {
        xhr.open(data ? 'POST' : 'GET', API_URL + '?' + query, false);
        xhr.setRequestHeader('Content-Type', 'application/json; charset=utf-8');
        xhr.send(data ? JSON.stringify(data) : null);

        const response = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 400 && !response.message) {
            response.message = 'Sunucu hatası: HTTP ' + xhr.status;
        }
        return response;
    } catch (error) {
        return {
            success: false,
            message: 'API bağlantısı kurulamadı. Projeyi XAMPP üzerinden http://localhost/... ile açın. (' + error.message + ')'
        };
    }
}

function apiUpload(action, formData) {
    const xhr = new XMLHttpRequest();
    const query = buildQuery({ action: action });

    try {
        xhr.open('POST', API_URL + '?' + query, false);
        xhr.send(formData);

        const response = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 400 && !response.message) {
            response.message = 'Sunucu hatası: HTTP ' + xhr.status;
        }
        return response;
    } catch (error) {
        return {
            success: false,
            message: 'API bağlantısı kurulamadı. (' + error.message + ')'
        };
    }
}

function apiData(action, params) {
    const response = apiRequest(action, null, params);
    return response.success ? response.data : null;
}

function storeCurrentUser(user) {
    const json = JSON.stringify(user);
    try { localStorage.setItem('libUser', json); } catch(e) {}
    try { window.name = json; } catch(e) {}
    try { sessionStorage.setItem('currentUser', json); } catch(e) {}
}

function refreshStoredUser(userId) {
    const user = apiData('user', { id: userId });
    if (user) storeCurrentUser(user);
    return user;
}

function loginUser(username, password) {
    const response = apiRequest('login', { username: username, password: password });
    if (response.success && response.user) {
        storeCurrentUser(response.user);
    }
    return response;
}

function registerUser(username, email, password, fullName) {
    return apiRequest('register', {
        username: username,
        email: email,
        password: password,
        full_name: fullName
    });
}

function logoutUser() {
    if (confirm('Çıkış yapmak istediğinize emin misiniz?')) {
        try { localStorage.removeItem('libUser'); } catch(e) {}
        try { window.name = ''; } catch(e) {}
        try { sessionStorage.removeItem('currentUser'); } catch(e) {}
        alert('✅ Başarıyla çıkış yapıldı.');
        window.location.href = 'login.html';
    }
}

function getCurrentUser() {
    try {
        const ls = localStorage.getItem('libUser');
        if (ls) {
            const data = JSON.parse(ls);
            if (data && data.id) return data;
        }
    } catch(e) {}

    try {
        if (window.name) {
            const data = JSON.parse(window.name);
            if (data && data.id) {
                storeCurrentUser(data);
                return data;
            }
        }
    } catch(e) {}

    try {
        const ss = sessionStorage.getItem('currentUser');
        if (ss) {
            const data = JSON.parse(ss);
            if (data && data.id) {
                storeCurrentUser(data);
                return data;
            }
        }
    } catch(e) {}

    return null;
}

function isLoggedIn() {
    return getCurrentUser() !== null;
}

function getUserById(userId) {
    return apiData('user', { id: userId });
}

function updateUsername(userId, newUsername) {
    const response = apiRequest('update_username', { id: userId, username: newUsername });
    if (response.success) refreshStoredUser(userId);
    return response;
}

function updatePassword(userId, oldPassword, newPassword) {
    return apiRequest('update_password', {
        id: userId,
        old_password: oldPassword,
        new_password: newPassword
    });
}

function updateProfileImage(userId, imageFile) {
    let response;
    if (imageFile instanceof File) {
        const fd = new FormData();
        fd.append('id', String(userId));
        fd.append('profile_image', imageFile, imageFile.name);
        response = apiUpload('update_profile_image', fd);
    } else {
        response = apiRequest('update_profile_image', {
            id: userId,
            profile_image: imageFile
        });
    }
    if (response.success) refreshStoredUser(userId);
    return response;
}

function getBooks(search = '') {
    return apiData('books', { search: search }) || [];
}

function getBook(id) {
    return apiData('books', { id: id }) || null;
}

function addBook(title, author, category, year, copies, description, coverFile) {
    if (coverFile instanceof File) {
        const fd = new FormData();
        fd.append('title', title);
        fd.append('author', author);
        fd.append('category', category || 'Genel');
        fd.append('publish_year', String(year || ''));
        fd.append('copies', String(copies || 1));
        fd.append('description', description || '');
        if (coverFile.size > 0) fd.append('cover_image', coverFile);
        return apiUpload('add_book', fd);
    }
    return apiRequest('add_book', {
        title: title,
        author: author,
        category: category,
        publish_year: year,
        copies: copies,
        description: description,
        cover_image: coverFile
    });
}

function updateBook(id, title, author, category, year, description, coverFile) {
    if (coverFile instanceof File) {
        const fd = new FormData();
        fd.append('id', String(id));
        fd.append('title', title);
        fd.append('author', author);
        fd.append('category', category || 'Genel');
        fd.append('publish_year', String(year || ''));
        fd.append('description', description || '');
        if (coverFile.size > 0) fd.append('cover_image', coverFile);
        return apiUpload('update_book', fd);
    }
    return apiRequest('update_book', {
        id: id,
        title: title,
        author: author,
        category: category,
        publish_year: year,
        description: description,
        cover_image: coverFile
    });
}

function deleteBook(id) {
    return apiRequest('delete_book', { id: id });
}

function getCounts() {
    return apiData('counts') || {
        books: 0,
        users: 0,
        borrowed: 0,
        total_borrowed: 0
    };
}

function getBookCount() {
    return getCounts().books;
}

function getUserCount() {
    return getCounts().users;
}

function getBorrowedCount() {
    return getCounts().borrowed;
}

function getTotalBorrowedCount() {
    return getCounts().total_borrowed;
}

function getCategories() {
    return apiData('categories') || [];
}

function getBooksByCategory(category, search = '') {
    return apiData('books', { category: category, search: search }) || [];
}

function borrowBook(userId, bookId) {
    return apiRequest('borrow', { user_id: userId, book_id: bookId });
}

function returnBook(borrowedId) {
    return apiRequest('return', { borrowed_id: borrowedId });
}

function getUserBorrowedBooks(userId) {
    return apiData('borrowed_user', { user_id: userId }) || [];
}

function getUserActiveBorrows(userId) {
    return apiData('active_user', { user_id: userId }) || [];
}

function getAllBorrowedBooks() {
    return apiData('all_borrowed') || [];
}

function getAllUsers() {
    return apiData('users') || [];
}

function initDatabase() {
    const response = apiRequest('status');
    if (!response.success) {
        console.error(response.message);
    }
    finishDBReady();
}

function sendMessage(name, email, subject, message) {
    return apiRequest('send_message', {
        name: name,
        email: email,
        subject: subject,
        message: message
    });
}

function getMessages() {
    const response = apiRequest('get_messages');
    return response.data || [];
}

initDatabase();

