// App state
let state = {
    releases: [],
    activeFilter: 'All',
    searchQuery: '',
    theme: localStorage.getItem('theme') || 'dark',
    selectedUpdate: null
};

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const refreshSpinner = document.getElementById('refresh-spinner');
const statusText = document.getElementById('status-text');
const statusInfo = document.getElementById('status-info');
const searchInput = document.getElementById('search-input');
const filterContainer = document.getElementById('filter-container');
const skeletonLoader = document.getElementById('skeleton-loader');
const emptyState = document.getElementById('empty-state');
const releasesTimeline = document.getElementById('releases-timeline');
const themeToggleBtn = document.getElementById('theme-toggle-btn');
const clearFiltersBtn = document.getElementById('clear-filters-btn');

// Counts
const countAll = document.getElementById('count-all');
const countFeature = document.getElementById('count-feature');
const countAnnouncement = document.getElementById('count-announcement');
const countChange = document.getElementById('count-change');
const countIssue = document.getElementById('count-issue');
const countDeprecation = document.getElementById('count-deprecation');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCountDisplay = document.getElementById('char-count');
const closeModalBtn = document.getElementById('close-modal-btn');
const copyTweetBtn = document.getElementById('copy-tweet-btn');
const submitTweetBtn = document.getElementById('submit-tweet-btn');
const modalLinkDisplay = document.getElementById('modal-link-display');

// Toast Elements
const toast = document.getElementById('toast');
const toastMessage = document.getElementById('toast-message');

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    fetchReleases();
    setupEventListeners();
});

// Theme Initialization
function initTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    updateThemeIcon();
}

function updateThemeIcon() {
    const icon = themeToggleBtn.querySelector('i');
    if (state.theme === 'light') {
        icon.className = 'fa-solid fa-sun';
    } else {
        icon.className = 'fa-solid fa-moon';
    }
}

function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('theme', state.theme);
    document.documentElement.setAttribute('data-theme', state.theme);
    updateThemeIcon();
}

// Fetch releases from Python backend
async function fetchReleases(force = false) {
    showLoading();
    try {
        const url = `/api/releases${force ? '?force=true' : ''}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error('Failed to fetch release notes');
        
        const data = await response.json();
        if (data.status === 'success') {
            state.releases = data.releases;
            
            // Format status text
            const timestampStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            if (data.source === 'cache') {
                statusText.innerText = `Updated at ${timestampStr} (Cached)`;
            } else {
                statusText.innerText = `Refreshed feed at ${timestampStr}`;
            }
            statusInfo.className = 'status-info';
            
            updateCategoryCounts();
            renderReleases();
            showToast(force ? 'Feed refreshed successfully!' : 'Feed loaded successfully!');
        } else {
            throw new Error(data.message || 'Unknown server error');
        }
    } catch (error) {
        console.error(error);
        statusText.innerText = 'Error fetching feed';
        statusInfo.className = 'status-info loading'; // visual indicator of error
        showToast(error.message, true);
        
        // Show empty state if no releases in memory
        if (state.releases.length === 0) {
            releasesTimeline.classList.add('hidden');
            skeletonLoader.classList.add('hidden');
            emptyState.classList.remove('hidden');
        }
    } finally {
        hideLoading();
    }
}

// Sidebar counts update
function updateCategoryCounts() {
    let counts = { All: 0, Feature: 0, Announcement: 0, Change: 0, Issue: 0, Deprecation: 0 };
    
    state.releases.forEach(release => {
        release.updates.forEach(upd => {
            counts.All++;
            const type = upd.type;
            if (counts[type] !== undefined) {
                counts[type]++;
            } else {
                // Handle any unexpected types as general Announcement or Change
                counts.Announcement++;
            }
        });
    });
    
    countAll.innerText = counts.All;
    countFeature.innerText = counts.Feature;
    countAnnouncement.innerText = counts.Announcement;
    countChange.innerText = counts.Change;
    countIssue.innerText = counts.Issue;
    countDeprecation.innerText = counts.Deprecation;
}

// Render releases based on filters and search
function renderReleases() {
    releasesTimeline.innerHTML = '';
    
    let filteredReleases = [];
    
    state.releases.forEach(release => {
        let matchingUpdates = release.updates.filter(upd => {
            // Filter by Type
            const typeMatches = state.activeFilter === 'All' || upd.type === state.activeFilter;
            
            // Filter by Search Query
            const textToSearch = `${release.date} ${upd.type} ${upd.text}`.toLowerCase();
            const searchMatches = state.searchQuery === '' || textToSearch.includes(state.searchQuery.toLowerCase());
            
            return typeMatches && searchMatches;
        });
        
        if (matchingUpdates.length > 0) {
            filteredReleases.push({
                ...release,
                updates: matchingUpdates
            });
        }
    });
    
    if (filteredReleases.length === 0) {
        releasesTimeline.classList.add('hidden');
        emptyState.classList.remove('hidden');
        return;
    }
    
    emptyState.classList.add('hidden');
    releasesTimeline.classList.remove('hidden');
    
    filteredReleases.forEach(day => {
        const dayElement = document.createElement('div');
        dayElement.className = 'timeline-day';
        
        // Day Header
        const headerEl = document.createElement('div');
        headerEl.className = 'timeline-date-header';
        headerEl.innerHTML = `
            <h2>${day.date}</h2>
            <div class="timeline-date-line"></div>
        `;
        dayElement.appendChild(headerEl);
        
        // Updates container for this day
        const updatesContainer = document.createElement('div');
        updatesContainer.className = 'timeline-day-updates';
        
        day.updates.forEach(upd => {
            const cardEl = document.createElement('article');
            cardEl.className = `release-card type-${upd.type.toLowerCase()}`;
            
            // Generate distinct card content
            cardEl.innerHTML = `
                <div class="release-card-header">
                    <div class="card-badge-container">
                        <span class="update-badge badge-${upd.type.toLowerCase()}">${upd.type}</span>
                    </div>
                    <span class="release-card-date"><i class="fa-regular fa-calendar"></i> ${day.date}</span>
                </div>
                <div class="release-card-body">
                    ${upd.html}
                </div>
                <div class="release-card-actions">
                    <button class="btn-icon btn-tweet-action" title="Compose Tweet about this update">
                        <i class="fa-brands fa-x-twitter"></i> <span>Tweet</span>
                    </button>
                    <button class="btn-icon btn-copy-text" title="Copy clean text content">
                        <i class="fa-regular fa-copy"></i> <span>Copy</span>
                    </button>
                    <button class="btn-icon btn-copy-link" title="Copy link to official release notes">
                        <i class="fa-solid fa-link"></i> <span>Link</span>
                    </button>
                </div>
            `;
            
            // Attach event listeners
            cardEl.querySelector('.btn-tweet-action').addEventListener('click', () => openTweetModal(day, upd));
            cardEl.querySelector('.btn-copy-text').addEventListener('click', () => copyToClipboard(upd.text, 'Text copied to clipboard!'));
            cardEl.querySelector('.btn-copy-link').addEventListener('click', () => copyToClipboard(day.link, 'Link copied to clipboard!'));
            
            updatesContainer.appendChild(cardEl);
        });
        
        dayElement.appendChild(updatesContainer);
        releasesTimeline.appendChild(dayElement);
    });
}

// Loading States
function showLoading() {
    skeletonLoader.classList.remove('hidden');
    releasesTimeline.classList.add('hidden');
    emptyState.classList.add('hidden');
    refreshSpinner.classList.add('rotating');
    refreshBtn.disabled = true;
    statusInfo.classList.add('loading');
    statusText.innerText = 'Refreshing release feed...';
}

function hideLoading() {
    skeletonLoader.classList.add('hidden');
    refreshSpinner.classList.remove('rotating');
    refreshBtn.disabled = false;
    statusInfo.classList.remove('loading');
}

// Toast System
function showToast(message, isError = false) {
    toastMessage.innerText = message;
    if (isError) {
        toast.classList.add('toast-error');
    } else {
        toast.classList.remove('toast-error');
    }
    toast.classList.remove('hidden');
    
    // Slide up animation delay
    setTimeout(() => {
        toast.classList.add('hidden');
    }, 3000);
}

// Clipboard copying
async function copyToClipboard(text, successMsg) {
    try {
        await navigator.clipboard.writeText(text);
        showToast(successMsg);
    } catch (err) {
        console.error('Could not copy text: ', err);
        showToast('Failed to copy to clipboard', true);
    }
}

// Twitter Composer Modal
function openTweetModal(day, update) {
    state.selectedUpdate = { day, update };
    
    // Generate default tweet text
    // E.g. "BigQuery Release (June 16, 2026): Announcement - Table Explorer behavior is moving to the Reference panel... https://docs.cloud.google.com/bigquery/docs/release-notes#June_16_2026 #BigQuery"
    const titlePrefix = `BigQuery Update (${day.date}): [${update.type}] `;
    const tags = " #BigQuery #GoogleCloud";
    const url = day.link || "https://cloud.google.com/bigquery/docs/release-notes";
    
    // Total character limit is 280
    // Keep space for: titlePrefix + body (excerpt) + URL + tags
    const fixedLength = titlePrefix.length + url.length + tags.length + 2; // +2 for spaces/newlines
    const maxBodyLength = 280 - fixedLength;
    
    let bodyText = update.text;
    if (bodyText.length > maxBodyLength) {
        bodyText = bodyText.substring(0, maxBodyLength - 3) + "...";
    }
    
    const tweetText = `${titlePrefix}\n"${bodyText}"\n\nRead more: ${url}${tags}`;
    
    tweetTextarea.value = tweetText;
    modalLinkDisplay.innerText = url;
    modalLinkDisplay.href = url;
    
    updateCharCount();
    
    tweetModal.classList.remove('hidden');
    tweetTextarea.focus();
}

function closeTweetModal() {
    tweetModal.classList.add('hidden');
    state.selectedUpdate = null;
}

function updateCharCount() {
    const currentLength = tweetTextarea.value.length;
    const remaining = 280 - currentLength;
    
    charCountDisplay.innerText = remaining;
    
    charCountDisplay.classList.remove('warning', 'danger');
    if (remaining < 50 && remaining >= 20) {
        charCountDisplay.classList.add('warning');
    } else if (remaining < 20) {
        charCountDisplay.classList.add('danger');
    }
    
    // Disable submit button if over character limit
    if (remaining < 0) {
        submitTweetBtn.disabled = true;
        submitTweetBtn.style.opacity = 0.5;
        submitTweetBtn.style.cursor = 'not-allowed';
    } else {
        submitTweetBtn.disabled = false;
        submitTweetBtn.style.opacity = 1;
        submitTweetBtn.style.cursor = 'pointer';
    }
}

function submitTweet() {
    const text = tweetTextarea.value;
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(twitterUrl, '_blank', 'noopener,noreferrer');
    closeTweetModal();
}

// Event Listeners setup
function setupEventListeners() {
    // Theme toggle
    themeToggleBtn.addEventListener('click', toggleTheme);
    
    // Refresh button
    refreshBtn.addEventListener('click', () => fetchReleases(true));
    
    // Search input (with debounce)
    let searchTimeout;
    searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            state.searchQuery = e.target.value;
            renderReleases();
        }, 300);
    });
    
    // Filters selector
    filterContainer.querySelectorAll('.filter-option').forEach(option => {
        option.addEventListener('click', () => {
            // Remove active class from all options
            filterContainer.querySelectorAll('.filter-option').forEach(opt => opt.classList.remove('active'));
            
            // Add active to current
            option.classList.add('active');
            
            state.activeFilter = option.getAttribute('data-type');
            renderReleases();
        });
    });
    
    // Clear filters button (empty state)
    clearFiltersBtn.addEventListener('click', () => {
        searchInput.value = '';
        state.searchQuery = '';
        
        // Reset category filter to All
        filterContainer.querySelectorAll('.filter-option').forEach(opt => {
            if (opt.getAttribute('data-type') === 'All') {
                opt.classList.add('active');
            } else {
                opt.classList.remove('active');
            }
        });
        state.activeFilter = 'All';
        
        renderReleases();
    });
    
    // Modal Close
    closeModalBtn.addEventListener('click', closeTweetModal);
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeTweetModal();
        }
    });
    
    // Tweet character counting
    tweetTextarea.addEventListener('input', updateCharCount);
    
    // Tweet submit
    submitTweetBtn.addEventListener('click', submitTweet);
    
    // Copy Tweet content
    copyTweetBtn.addEventListener('click', () => {
        copyToClipboard(tweetTextarea.value, 'Tweet text copied!');
    });
}
