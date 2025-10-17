let businesses = [];
let filteredBusinesses = [];
let favorites = JSON.parse(localStorage.getItem('favorites')) || [];
let currentCategory = 'all';
let searchTerm = '';
let map;
let markers = [];

// map
function initMap() {
    map = L.map('map').setView([14.5995, 120.9842], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors'
    }).addTo(map);

    map.on('click', onMapClick);
    map.on('moveend', async () => {
        const center = map.getCenter();
        await fetchBusinessesAt(center.lat, center.lng);
    });
}

// reverse geocoding
async function reverseGeocode(lat, lng) {
    try {
        const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`;
        const data = await cachedFetch(url);
        return data.display_name || `${lat}, ${lng}`;
    } catch (error) {
        console.error('Reverse geocode error:', error);
        return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    }
}

// nominitanim use geocoding tangina last na ayos na to pag di gumana canclep project
async function geocode(query) {
    try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}`;
        const data = await cachedFetch(url);
        if (data.length === 0) throw new Error('No results found');
        return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), display_name: data[0].display_name };
    } catch (error) {
        console.error('Geocode error:', error);
        throw error; // Re-throw to handle in calling functions
    }
}

// search
async function searchLocation() {
    const query = document.getElementById('locationInput').value.trim();
    if (!query) return;
    try {
        const result = await geocode(query);
        if (result) {
            map.setView([result.lat, result.lng], 15);
            L.marker([result.lat, result.lng]).addTo(map)
                .bindPopup(`<b>${result.display_name}</b>`).openPopup();
            // fetch businesses at this location
            await fetchBusinessesAt(result.lat, result.lng);
        } else {
            alert('Location not found');
        }
    } catch (error) {
        console.error('Error searching location:', error);
        alert('Error searching location. Please try again.');
    }
}

// para sa input ng location
document.getElementById('locationInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        searchLocation();
    }
});

// fetch businesses at location
async function fetchBusinessesAt(lat, lng, nameFilter = null) {
    // Clear previous businesses to show only current location's businesses
    businesses = [];
    const query = `[out:json]; (node(around:5000,${lat},${lng})[amenity]; node(around:5000,${lat},${lng})[shop]; node(around:5000,${lat},${lng})[tourism]; node(around:5000,${lat},${lng})[leisure]; node(around:5000,${lat},${lng})[office];); out;`;
    const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`;

    try {
        const data = await cachedFetch(url);
        console.log(`Fetched ${data.elements ? data.elements.length : 0} elements from Overpass API`);
        let added = false;

        if (data.elements && data.elements.length > 0) {
            const elements = data.elements.slice(0, 50); // increased limit to 50 for more businesses
            const geoPromises = elements.map(async (element) => {
                try {
                    const addr = await reverseGeocode(element.lat, element.lon);
                    return { element, addr };
                } catch (geoError) {
                    console.error('Geocode error for element:', geoError);
                    return { element, addr: `${element.lat.toFixed(4)}, ${element.lon.toFixed(4)}` }; // use coords as address
                }
            });
            const geoResults = await Promise.all(geoPromises);
            for (const result of geoResults) {
                if (result) {
                    const { element, addr } = result;
                    let category = 'store'; // default
                     const amenity = element.tags.amenity;
                     const shop = element.tags.shop;
                     const leisure = element.tags.leisure;
                     const office = element.tags.office;
                     const tourism = element.tags.tourism;
                     if (amenity === 'cafe' || shop === 'coffee') category = 'coffee';
                     else if (amenity === 'restaurant') category = 'restaurant';
                     else if (amenity === 'hairdresser' || amenity === 'beauty' || shop === 'hairdresser') category = 'salon';
                     else if (amenity === 'hospital') category = 'hospital';
                     else if (amenity === 'police') category = 'police';
                     else if (leisure === 'park') category = 'park';
                     else if (office === 'government') category = 'government';
                     else if (amenity === 'pharmacy') category = 'pharmacy';
                     else if (amenity === 'bank') category = 'bank';
                     else if (amenity === 'school' || amenity === 'university' || amenity === 'college') category = 'school';
                     else if (tourism === 'hotel' || amenity === 'hotel') category = 'hotel';
                     else if (tourism === 'museum') category = 'museum';
                     else if (amenity === 'cinema') category = 'cinema';
                     else if (leisure === 'sports_centre' || amenity === 'gym' || leisure === 'fitness_centre') category = 'gym';
                     else if (shop) category = 'store';

                    const businessName = element.tags.name || `Unnamed ${amenity || shop || 'Place'}`;
                    // If nameFilter is provided, only add businesses that match the name
                    if (nameFilter && !businessName.toLowerCase().includes(nameFilter.toLowerCase())) {
                        continue;
                    }

                    const business = {
                        id: Date.now() + Math.floor(Math.random() * 10000), // more unique id
                        name: businessName,
                        address: addr,
                        category: category,
                        lat: element.lat,
                        lng: element.lon,
                        description: element.tags.description || element.tags.note || element.tags.website || "",
                        openingHours: element.tags.opening_hours || "",
                        phone: element.tags.phone || element.tags.contact_phone || "",
                        website: element.tags.website || element.tags.contact_website || "",
                        rating: element.tags.rating || null,
                        email: element.tags.email || element.tags.contact_email || "",
                        cuisine: element.tags.cuisine || "",
                        wheelchair: element.tags.wheelchair || "",
                        smoking: element.tags.smoking || "",
                        takeaway: element.tags.takeaway || "",
                        delivery: element.tags.delivery || "",
                        internet_access: element.tags.internet_access || "",
                        capacity: element.tags.capacity || "",
                        rooms: element.tags.rooms || "",
                        stars: element.tags.stars || "",
                        brand: element.tags.brand || "",
                        operator: element.tags.operator || ""
                    };
                    businesses.push(business);
                    added = true;
                }
            }
        }

        // Only add fallback if no nameFilter is provided (i.e., not searching by name)
        if (!added && !nameFilter) {
            // fallback to default if no businesses found
            try {
                const address = await reverseGeocode(lat, lng);
                const newBusiness = {
                    id: Date.now(),
                    name: `Business at ${address.split(',')[0]}`,
                    address: address,
                    category: 'store',
                    lat: lat,
                    lng: lng,
                    description: "",
                    openingHours: "",
                    phone: "",
                    website: "",
                    rating: null,
                    email: "",
                    cuisine: "",
                    wheelchair: "",
                    smoking: "",
                    takeaway: "",
                    delivery: "",
                    internet_access: "",
                    capacity: "",
                    rooms: "",
                    stars: "",
                    brand: "",
                    operator: ""
                };
                businesses.push(newBusiness);
            } catch (geoError) {
                console.error('Fallback geocode error:', geoError);
                // create without address
                const newBusiness = {
                    id: Date.now(),
                    name: `Business at ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
                    address: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
                    category: 'store',
                    lat: lat,
                    lng: lng,
                    description: ""
                };
                businesses.push(newBusiness);
            }
        }

        localStorage.setItem('businesses', JSON.stringify(businesses));
        filteredBusinesses = [...businesses];
        displayBusinesses(filteredBusinesses);
    } catch (error) {
        console.error('Error fetching businesses:', error);
        // Only add fallback if no nameFilter
        if (!nameFilter) {
            // fallback to default
            try {
                const address = await reverseGeocode(lat, lng);
                const newBusiness = {
                    id: Date.now(),
                    name: `Business at ${address.split(',')[0]}`,
                    address: address,
                    category: 'store',
                    lat: lat,
                    lng: lng,
                    description: "",
                    openingHours: "",
                    phone: "",
                    website: "",
                    rating: null,
                    email: "",
                    cuisine: "",
                    wheelchair: "",
                    smoking: "",
                    takeaway: "",
                    delivery: "",
                    internet_access: "",
                    capacity: "",
                    rooms: "",
                    stars: "",
                    brand: "",
                    operator: ""
                };
                businesses.push(newBusiness);
            } catch (geoError) {
                console.error('Fallback geocode error:', geoError);
                const newBusiness = {
                    id: Date.now(),
                    name: `Business at ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
                    address: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
                    category: 'store',
                    lat: lat,
                    lng: lng,
                    description: "",
                    openingHours: "",
                    phone: "",
                    website: "",
                    rating: null,
                    email: "",
                    cuisine: "",
                    wheelchair: "",
                    smoking: "",
                    takeaway: "",
                    delivery: "",
                    internet_access: "",
                    capacity: "",
                    rooms: "",
                    stars: "",
                    brand: "",
                    operator: ""
                };
                businesses.push(newBusiness);
            }
        }
        localStorage.setItem('businesses', JSON.stringify(businesses));
        filteredBusinesses = [...businesses];
        displayBusinesses(filteredBusinesses);
    }
}

// click sa map
async function onMapClick(e) {
    const { lat, lng } = e.latlng;
    try {
        await fetchBusinessesAt(lat, lng);
      
        displayBusinesses(filteredBusinesses);
    } catch (error) {
        console.error('Error fetching businesses on map click:', error);
        alert('Error fetching businesses. Please try again.');
    }
}

// load data
function loadData() {
    // load data na galing sa local stoage
    const stored = JSON.parse(localStorage.getItem('businesses')) || [];
    businesses = stored;
    filteredBusinesses = [...businesses];
    displayBusinesses(filteredBusinesses);
}

// display businesses
function displayBusinesses(list) {
    const container = document.getElementById('businessList');
    container.innerHTML = '';
    
    markers.forEach(marker => map.removeLayer(marker));
    markers = [];
    list.forEach(business => {
        const item = document.createElement('div');
        item.className = 'business-item fade-in';
        const isFav = favorites.includes(business.id);
        item.innerHTML = `
            <div class="d-flex justify-content-between align-items-start">
                <h5>${business.name}</h5>
                <div>
                    <i class="fas fa-heart ${isFav ? 'text-danger' : 'text-muted'} me-2" onclick="toggleFavorite(${business.id}, event)" style="cursor: pointer;"></i>
                    <i class="fas fa-times text-muted" onclick="removeBusiness(${business.id}, event)" style="cursor: pointer;"></i>
                </div>
            </div>
            <p class="mb-1"><i class="fas fa-map-marker-alt"></i> ${business.address}</p>
            ${business.rating ? `<p class="mb-1"><i class="fas fa-star"></i> Rating: ${business.rating}</p>` : ''}
            ${business.openingHours ? `<p class="mb-1"><i class="fas fa-clock"></i> ${business.openingHours}</p>` : ''}
            ${business.phone ? `<p class="mb-1"><i class="fas fa-phone"></i> ${business.phone}</p>` : ''}
            ${business.email ? `<p class="mb-1"><i class="fas fa-envelope"></i> ${business.email}</p>` : ''}
            ${business.website ? `<p class="mb-1"><i class="fas fa-globe"></i> <a href="${business.website}" target="_blank">${business.website}</a></p>` : ''}
            ${business.cuisine ? `<p class="mb-1"><i class="fas fa-utensils"></i> Cuisine: ${business.cuisine}</p>` : ''}
            ${business.wheelchair ? `<p class="mb-1"><i class="fas fa-wheelchair"></i> Wheelchair: ${business.wheelchair}</p>` : ''}
            ${business.smoking ? `<p class="mb-1"><i class="fas fa-smoking"></i> Smoking: ${business.smoking}</p>` : ''}
            ${business.takeaway ? `<p class="mb-1"><i class="fas fa-shopping-bag"></i> Takeaway: ${business.takeaway}</p>` : ''}
            ${business.delivery ? `<p class="mb-1"><i class="fas fa-truck"></i> Delivery: ${business.delivery}</p>` : ''}
            ${business.internet_access ? `<p class="mb-1"><i class="fas fa-wifi"></i> Internet: ${business.internet_access}</p>` : ''}
            ${business.capacity ? `<p class="mb-1"><i class="fas fa-users"></i> Capacity: ${business.capacity}</p>` : ''}
            ${business.rooms ? `<p class="mb-1"><i class="fas fa-bed"></i> Rooms: ${business.rooms}</p>` : ''}
            ${business.stars ? `<p class="mb-1"><i class="fas fa-star"></i> Stars: ${business.stars}</p>` : ''}
            ${business.brand ? `<p class="mb-1"><i class="fas fa-building"></i> Brand: ${business.brand}</p>` : ''}
            ${business.operator ? `<p class="mb-1"><i class="fas fa-user-tie"></i> Operator: ${business.operator}</p>` : ''}
            ${business.description ? `<p class="text-muted mb-2">${business.description}</p>` : ''}
            <button class="btn btn-primary btn-sm me-2" onclick="viewOnMap(${business.lat}, ${business.lng})">View on Map</button>
            <button class="btn btn-secondary btn-sm" onclick="showDirections(${business.lat}, ${business.lng})">Show Directions</button>
        `;
        container.appendChild(item);
        
        const marker = L.marker([business.lat, business.lng]).addTo(map)
            .bindPopup(`<b>${business.name}</b><br>${business.address}`);
        markers.push(marker);
    });
}


function toggleFavorite(id, event) {
    event.stopPropagation();
    if (favorites.includes(id)) {
        favorites = favorites.filter(f => f !== id);
    } else {
        favorites.push(id);
    }
    localStorage.setItem('favorites', JSON.stringify(favorites));
    displayBusinesses(filteredBusinesses);
}


function removeBusiness(id, event) {
    event.stopPropagation();
    businesses = businesses.filter(b => b.id !== id);
    filteredBusinesses = filteredBusinesses.filter(b => b.id !== id);
    localStorage.setItem('businesses', JSON.stringify(businesses));
    displayBusinesses(filteredBusinesses);
}


function viewOnMap(lat, lng) {
    map.setView([lat, lng], 18); // hihg zoom
    L.marker([lat, lng]).addTo(map)
        .bindPopup(`<b>Business Location</b><br>Lat: ${lat.toFixed(6)}, Lng: ${lng.toFixed(6)}`).openPopup();
}

function showDirections(destLat, destLng) {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition((position) => {
            const { latitude: userLat, longitude: userLng } = position.coords;
            const url = `https://www.openstreetmap.org/directions?engine=graphhopper_car&route=${userLat},${userLng};${destLat},${destLng}`;
            window.open(url, '_blank');
        }, (error) => {
            alert('Unable to retrieve your location. Please allow location access. Error: ' + error.message);
        });
    } else {
        alert('Geolocation is not supported by this browser.');
    }
}


document.getElementById('searchInput').addEventListener('input', async (e) => {
    searchTerm = e.target.value.toLowerCase();
    applyFilters();
    // pag walang filiter autoamtaic
    if (filteredBusinesses.length === 0 && searchTerm.length > 2) {
        const center = map.getCenter();
        await fetchBusinessesAt(center.lat, center.lng, searchTerm);
    }
});


document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentCategory = btn.dataset.category;
        applyFilters();
    });
});

// Toggle categories functionality
let categoriesExpanded = false;
const toggleBtn = document.getElementById('toggleCategories');
const allFilterBtns = document.querySelectorAll('.filter-btn');
const defaultCategories = ['all', 'coffee', 'restaurant', 'salon', 'store'];

function initializeCategoryToggle() {
    // Initially hide additional categories
    allFilterBtns.forEach(btn => {
        const category = btn.dataset.category;
        if (!defaultCategories.includes(category)) {
            btn.style.display = 'none';
        }
    });

    toggleBtn.textContent = '>';

    toggleBtn.addEventListener('click', () => {
        categoriesExpanded = !categoriesExpanded;
        allFilterBtns.forEach(btn => {
            const category = btn.dataset.category;
            if (defaultCategories.includes(category)) {
                btn.style.display = 'inline-block';
            } else {
                btn.style.display = categoriesExpanded ? 'inline-block' : 'none';
            }
        });
        toggleBtn.textContent = categoriesExpanded ? '<' : '>';
    });
}

// Call initialization after DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    initializeCategoryToggle();
});




function applyFilters() {
    filteredBusinesses = businesses.filter(business => {
        const matchesCategory = currentCategory === 'all' || business.category === currentCategory;
        const matchesSearch = business.name.toLowerCase().includes(searchTerm) || business.description.toLowerCase().includes(searchTerm);
        return matchesCategory && matchesSearch;
    });
    displayBusinesses(filteredBusinesses);
}


function showSettings() {
    const modal = new bootstrap.Modal(document.getElementById('settingsModal'));
    modal.show();
}


function findNearMe() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(async (position) => {
            const { latitude, longitude } = position.coords;
            map.setView([latitude, longitude], 15);
            L.marker([latitude, longitude]).addTo(map)
                .bindPopup('You are here!').openPopup();
            // para sa fetching ng current bussines sa location wag galawin to gie
            try {
                await fetchBusinessesAt(latitude, longitude);
            } catch (error) {
                console.error('Error fetching businesses near me:', error);
                alert('Error fetching businesses near your location.');
            }
        }, (error) => {
            alert('Unable to retrieve your location. Please allow location access or use the location search bar above. Error: ' + error.message);
        });
    } else {
        alert('Geolocation is not supported by this browser. Please use the location search bar above.');
    }
}

document.getElementById('darkModeToggle').addEventListener('change', (e) => {
    document.body.classList.toggle('dark-mode', e.target.checked);
    localStorage.setItem('darkMode', e.target.checked);
});


if (localStorage.getItem('darkMode') === 'true') {
    document.body.classList.add('dark-mode');
    document.getElementById('darkModeToggle').checked = true;
}


function showFavorites() {
    const favBusinesses = businesses.filter(b => favorites.includes(b.id));
    displayBusinesses(favBusinesses);
}


if (window.location.search.includes('admin=true')) {
    document.querySelector('.container-fluid').style.display = 'none';
    showAdminLogin();
}

function showAdminLogin() {
    
    const loginHtml = `
        <div class="d-flex justify-content-center align-items-center vh-100">
            <div class="card p-4" style="width: 400px;">
                <h3 class="text-center mb-4">Admin Login</h3>
                <form id="loginForm">
                    <div class="mb-3">
                        <input type="text" class="form-control" id="username" placeholder="Username" required>
                    </div>
                    <div class="mb-3">
                        <input type="password" class="form-control" id="password" placeholder="Password" required>
                    </div>
                    <button type="submit" class="btn btn-primary w-100">Login</button>
                </form>
            </div>
        </div>
    `;
    document.body.innerHTML = loginHtml;
    document.getElementById('loginForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;
        if (username === 'admin' && password === 'thisbothishandsome') {
            showAdminDashboard();
        } else {
            alert('Invalid credentials');
        }
    });
}

function showAdminDashboard() {
    const dashboardHtml = `
        <nav class="navbar navbar-expand-lg navbar-dark bg-dark">
            <div class="container-fluid">
                <a class="navbar-brand" href="#"><i class="fas fa-cog"></i> Admin Panel</a>
                <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#adminNav">
                    <span class="navbar-toggler-icon"></span>
                </button>
                <div class="collapse navbar-collapse" id="adminNav">
                    <ul class="navbar-nav ms-auto">
                        <li class="nav-item">
                            <a class="nav-link" href="#" onclick="showDashboard()">Dashboard</a>
                        </li>
                        <li class="nav-item">
                            <a class="nav-link" href="#" onclick="showAddBusiness()">Add Business</a>
                        </li>
                        <li class="nav-item">
                            <a class="nav-link" href="#" onclick="showManageListings()">Manage Listings</a>
                        </li>
                        <li class="nav-item">
                            <a class="nav-link" href="#" onclick="showThemeSettings()">Theme Settings</a>
                        </li>
                        <li class="nav-item">
                            <a class="nav-link" href="#" onclick="logout()">Logout</a>
                        </li>
                    </ul>
                </div>
            </div>
        </nav>
        <div class="container mt-4" id="adminContent">
            <!-- Content will be loaded here -->
        </div>
    `;
    document.body.innerHTML = dashboardHtml;
    showDashboard();
}

function showDashboard() {
    document.getElementById('adminContent').innerHTML = `
        <h2>Dashboard</h2>
        <div class="row">
            <div class="col-md-4">
                <div class="card">
                    <div class="card-body">
                        <h5>Total Businesses</h5>
                        <h3>${businesses.length}</h3>
                    </div>
                </div>
            </div>
            <div class="col-md-4">
                <div class="card">
                    <div class="card-body">
                        <h5>Categories</h5>
                        <h3>${new Set(businesses.map(b => b.category)).size}</h3>
                    </div>
                </div>
            </div>
            <div class="col-md-4">
                <div class="card">
                    <div class="card-body">
                        <h5>Favorites</h5>
                        <h3>${favorites.length}</h3>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function showAddBusiness() {
    document.getElementById('adminContent').innerHTML = `
        <h2>Add Business</h2>
        <form id="addBusinessForm">
            <div class="mb-3">
                <input type="text" class="form-control" id="name" placeholder="Name" required>
            </div>
            <div class="mb-3">
                <input type="text" class="form-control" id="address" placeholder="Address" required>
            </div>
            <div class="mb-3">
                <select class="form-control" id="category" required>
                    <option value="coffee">Coffee Shop</option>
                    <option value="restaurant">Restaurant</option>
                    <option value="salon">Salon</option>
                    <option value="store">Store</option>
                    <option value="hospital">Hospital</option>
                    <option value="police">Police Station</option>
                    <option value="park">Park</option>
                    <option value="government">Government Office</option>
                    <option value="pharmacy">Pharmacy</option>
                    <option value="bank">Bank</option>
                    <option value="school">School</option>
                    <option value="hotel">Hotel</option>
                    <option value="museum">Museum</option>
                    <option value="cinema">Cinema</option>
                    <option value="gym">Gym</option>
                </select>
            </div>
            <div class="mb-3">
                <textarea class="form-control" id="description" placeholder="Description" required></textarea>
            </div>
            <button type="submit" class="btn btn-primary">Add Business</button>
        </form>
    `;
    document.getElementById('addBusinessForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const newBusiness = {
            id: Date.now(),
            name: document.getElementById('name').value,
            address: document.getElementById('address').value,
            category: document.getElementById('category').value,
            description: document.getElementById('description').value,
            openingHours: "",
            phone: "",
            website: "",
            rating: null,
            email: "",
            cuisine: "",
            wheelchair: "",
            smoking: "",
            takeaway: "",
            delivery: "",
            internet_access: "",
            capacity: "",
            rooms: "",
            stars: "",
            brand: "",
            operator: ""
        };
        businesses.push(newBusiness);
        localStorage.setItem('businesses', JSON.stringify(businesses.filter(b => !b.fromJson))); // Assuming initial are fromJson
        alert('Business added!');
        showDashboard();
    });
}

function showManageListings() {
    let html = '<h2>Manage Listings</h2>';
    businesses.forEach(business => {
        html += `
            <div class="card mb-3">
                <div class="card-body">
                    <h5>${business.name}</h5>
                    <p>${business.description}</p>
                    <button class="btn btn-warning btn-sm me-2" onclick="editBusiness(${business.id})">Edit</button>
                    <button class="btn btn-danger btn-sm" onclick="deleteBusiness(${business.id})">Delete</button>
                </div>
            </div>
        `;
    });
    document.getElementById('adminContent').innerHTML = html;
}

function editBusiness(id) {
    // simple edit, for brevity, just alert
    alert('Edit functionality not fully implemented');
}

function deleteBusiness(id) {
    businesses = businesses.filter(b => b.id !== id);
    localStorage.setItem('businesses', JSON.stringify(businesses));
    showManageListings();
}

function showThemeSettings() {
    document.getElementById('adminContent').innerHTML = `
        <h2>Theme Settings</h2>
        <p>Theme customization options here.</p>
        <!-- Add color pickers, etc. -->
    `;
}

function logout() {
    window.location.href = 'index.html';
}

function clearAllBusinesses() {
    businesses = [];
    filteredBusinesses = [];
    localStorage.removeItem('businesses');
    displayBusinesses(filteredBusinesses);
    markers.forEach(marker => map.removeLayer(marker));
    markers = [];
}

// initialize all
// Performance optimizations: Lazy loading and caching
const imageObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
// ===========================
// 🔒 Dev Tools Detection + Anti-Inspect System
// ===========================

let devtoolsOpen = false;
let devtoolsCheckInterval;

// 🧠 Function to detect if DevTools are open
function checkDevTools() {
    const threshold = 160;
    const widthThreshold = window.outerWidth - window.innerWidth > threshold;
    const heightThreshold = window.outerHeight - window.innerHeight > threshold;

    if (widthThreshold || heightThreshold) {
        if (!devtoolsOpen) {
            devtoolsOpen = true;
            triggerDevToolsAction();
        }
    } else {
        devtoolsOpen = false;
    }
}

// 🚨 Action when DevTools are detected
async function triggerDevToolsAction() {
    let ip = 'Unknown';
    let location = 'Unknown';

    try {
        const ipResponse = await fetch('https://api.ipify.org?format=json', { cache: 'no-store' });
        const ipData = await ipResponse.json();
        ip = ipData.ip;
    } catch (e) {
        console.error('Failed to get IP:', e);
    }

    try {
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    location = `${position.coords.latitude.toFixed(4)}, ${position.coords.longitude.toFixed(4)}`;
                    redirectToWarning(ip, location);
                },
                () => {
                    redirectToWarning(ip, location);
                },
                { timeout: 4000 }
            );
        } else {
            redirectToWarning(ip, location);
        }
    } catch (e) {
        redirectToWarning(ip, location);
    }
}

// ⚠️ Redirect to warning page
function redirectToWarning(ip, location) {
    const params = new URLSearchParams({
        ohnoh: 'true',
        ip: ip,
        location: location
    });
    setTimeout(() => {
        window.location.replace(`/?${params.toString()}`);
    }, 250);
}

// 🖱️ Detect right-click (context menu)
document.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    triggerDevToolsAction();
});

// ⌨️ Detect keyboard shortcuts for inspect element
document.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();

    if (
        e.key === 'F12' ||
        (e.ctrlKey && e.shiftKey && ['i', 'j', 'c'].includes(key)) ||
        (e.ctrlKey && key === 'u')
    ) {
        e.preventDefault();
        triggerDevToolsAction();
        return false;
    }

    if (e.key === 'F11') {
        // Allow fullscreen
        return;
    }
});

// 🕵️ Function for inspect attempts
function triggerInspectAttempt() {
    triggerDevToolsAction();
}

// 🕒 Start checking for DevTools
function startDevToolsDetection() {
    devtoolsCheckInterval = setInterval(checkDevTools, 700);
}

// 🧹 Stop checking (if needed)
function stopDevToolsDetection() {
    if (devtoolsCheckInterval) clearInterval(devtoolsCheckInterval);
}

// 🧩 Initialize detection on page load
document.addEventListener('DOMContentLoaded', () => {
    startDevToolsDetection();
});


// ===========================
// 📱 Notifications + Offline Support
// ===========================

// Request push notification permission
async function requestNotificationPermission() {
    if ('Notification' in window) {
        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
            console.log('Notification permission granted');
            return true;
        } else {
            console.log('Notification permission denied');
            return false;
        }
    }
    return false;
}

// Show a push notification
function showNotification(title, body, icon = '/favicon.ico') {
    if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(title, {
            body: body,
            icon: icon
        });
    }
}

// Example notification when new business added
function notifyBusinessAdded(businessName) {
    showNotification('New Business Added', `Check out ${businessName} on OpenFinder!`);
}

// Ask for permission on page load
document.addEventListener('DOMContentLoaded', async () => {
    await requestNotificationPermission();
});

// ===========================
// ⚙️ Register Service Worker (Offline Support)
// ===========================
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker
            .register('/sw.js')
            .then((registration) => {
                console.log('✅ Service Worker registered:', registration);
            })
            .catch((error) => {
                console.error('❌ Service Worker registration failed:', error);
            });
    });
}

// ===========================
// 🪣 Optional caching + search debounce (kept intact)
// ===========================
const apiCache = new Map();

async function cachedFetch(url, options = {}) {
    const cacheKey = url + JSON.stringify(options);
    if (apiCache.has(cacheKey)) return apiCache.get(cacheKey);

    try {
        const response = await fetch(url, options);
        const data = await response.json();
        apiCache.set(cacheKey, data);
        setTimeout(() => apiCache.delete(cacheKey), 300000); // 5 mins
        return data;
    } catch (error) {
        console.error('Cached fetch error:', error);
        throw error;
    }
}

// Debounce utility
function debounce(func, wait) {
    let timeout;
    return function (...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func(...args), wait);
    };
}

// Debounced search usage
const debouncedSearch = debounce((searchTerm) => {
    applyFilters();
    if (filteredBusinesses.length === 0 && searchTerm.length > 2) {
        const center = map.getCenter();
        fetchBusinessesAt(center.lat, center.lng, searchTerm);
    }
}, 300);

document.getElementById('searchInput').addEventListener('input', (e) => {
    searchTerm = e.target.value.toLowerCase();
    debouncedSearch(searchTerm);
});

// Lazy load images in business list
function lazyLoadBusinesses() {
    const businessItems = document.querySelectorAll('.business-item');
    businessItems.forEach(item => imageObserver.observe(item));
}

// Hook lazy load into display function
const originalDisplayBusinesses = displayBusinesses;
displayBusinesses = function(list) {
    originalDisplayBusinesses(list);
    lazyLoadBusinesses();
};


// ===========================
// ⚠️ Display warning if redirected
// ===========================
document.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has('ohnoh')) {
        const ip = urlParams.get('ip') || 'Unknown';
        const location = urlParams.get('location') || 'Unknown';
        document.body.innerHTML = `
            <div style="display:flex;justify-content:center;align-items:center;height:100vh;background:#000;color:#fff;font-family:Arial,sans-serif;">
                <div style="text-align:center;">
                    <h1>⚠️ Developer Tools Detected</h1>
                    <p>Please close developer tools to continue using OpenFinder.</p>
                    <p><strong>Your IP:</strong> ${ip}</p>
                    <p><strong>Your Location:</strong> ${location}</p>
                    <button onclick="window.location.href='/'"
                        style="padding:10px 20px;background:#667eea;color:white;border:none;border-radius:5px;cursor:pointer;">
                        Go Back
                    </button>
                </div>
            </div>
        `;
    }
});
