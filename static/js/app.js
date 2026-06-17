// Global Application State
let releaseNotes = [];
let activeCategory = 'all';
let searchQuery = '';
let sortOrder = 'desc'; // 'desc' = Newest first, 'asc' = Oldest first

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = document.getElementById('refresh-icon');
const lastUpdatedText = document.getElementById('last-updated-text');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search-btn');
const categoryFilters = document.getElementById('category-filters');
const sortOrderBtn = document.getElementById('sort-order-btn');
const sortOrderText = document.getElementById('sort-order-text');
const sortIcon = document.getElementById('sort-icon');
const releaseNotesGrid = document.getElementById('release-notes-grid');
const loadingState = document.getElementById('loading-state');
const emptyState = document.getElementById('empty-state');
const errorState = document.getElementById('error-state');
const errorMessage = document.getElementById('error-message');
const retryLoadBtn = document.getElementById('retry-load-btn');
const resetFiltersBtn = document.getElementById('reset-filters-btn');

// Tweet Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const closeModalBtn = document.getElementById('close-modal-btn');
const cancelTweetBtn = document.getElementById('cancel-tweet-btn');
const publishTweetBtn = document.getElementById('publish-tweet-btn');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCounter = document.getElementById('char-counter');
const charCounterWrapper = charCounter.parentElement;
const modalNoteBadge = document.getElementById('modal-note-badge');
const modalNoteDate = document.getElementById('modal-note-date');
const modalNoteSnippet = document.getElementById('modal-note-snippet');

// Toast Element
const toast = document.getElementById('toast');
const toastMessage = toast.querySelector('.toast-message');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes();
    setupEventListeners();
});

// Event Listeners Configuration
function setupEventListeners() {
    // Refresh feed
    refreshBtn.addEventListener('click', () => fetchReleaseNotes(true));
    retryLoadBtn.addEventListener('click', () => fetchReleaseNotes(true));
    
    // Search inputs
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.trim().toLowerCase();
        clearSearchBtn.style.display = searchQuery ? 'block' : 'none';
        renderNotes();
    });
    
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        searchInput.focus();
        renderNotes();
    });
    
    // Category tabs
    categoryFilters.addEventListener('click', (e) => {
        const filterTab = e.target.closest('.filter-tab');
        if (!filterTab) return;
        
        // Remove active class from all tabs
        document.querySelectorAll('.filter-tab').forEach(tab => tab.classList.remove('active'));
        
        // Add active class to clicked tab
        filterTab.classList.add('active');
        activeCategory = filterTab.getAttribute('data-category');
        
        renderNotes();
    });
    
    // Sort Order
    sortOrderBtn.addEventListener('click', () => {
        if (sortOrder === 'desc') {
            sortOrder = 'asc';
            sortOrderText.textContent = 'Oldest First';
            sortIcon.style.transform = 'rotate(180deg)';
        } else {
            sortOrder = 'desc';
            sortOrderText.textContent = 'Newest First';
            sortIcon.style.transform = 'rotate(0deg)';
        }
        renderNotes();
    });
    
    // Reset Filters from empty state
    resetFiltersBtn.addEventListener('click', resetAllFilters);
    
    // Tweet Modal events
    closeModalBtn.addEventListener('click', () => tweetModal.close());
    cancelTweetBtn.addEventListener('click', () => tweetModal.close());
    
    // Click outside modal to close
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            tweetModal.close();
        }
    });
    
    // Real-time character counting for Tweet composer
    tweetTextarea.addEventListener('input', () => {
        updateTweetCharacterCount();
    });
    
    publishTweetBtn.addEventListener('click', publishTweet);
}

// Fetch notes from Flask API
async function fetchReleaseNotes(forceRefresh = false) {
    showLoading(true);
    showError(false);
    showEmpty(false);
    
    if (forceRefresh) {
        refreshIcon.classList.add('refreshing');
        refreshBtn.disabled = true;
    }
    
    const endpoint = forceRefresh ? '/api/refresh' : '/api/release-notes';
    
    try {
        const response = await fetch(endpoint);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const result = await response.json();
        
        if (result.status === 'success') {
            releaseNotes = result.data;
            lastUpdatedText.textContent = `Feed loaded: ${result.last_updated}`;
            
            // Calculate and display category counts
            updateCategoryBadgesCounts();
            
            // Render release notes
            renderNotes();
            
            if (forceRefresh) {
                showToast("Latest release notes fetched successfully!");
            }
        } else {
            throw new Error(result.message || "Unknown error occurred.");
        }
    } catch (err) {
        console.error("Fetch failed:", err);
        errorMessage.textContent = err.message || "Failed to establish connections. Verify server is running.";
        showError(true);
    } finally {
        showLoading(false);
        if (forceRefresh) {
            refreshIcon.classList.remove('refreshing');
            refreshBtn.disabled = false;
        }
    }
}

// Update counts inside filter buttons
function updateCategoryBadgesCounts() {
    const counts = {
        all: releaseNotes.length,
        Feature: 0,
        Announcement: 0,
        Issue: 0,
        Breaking: 0,
        Change: 0
    };
    
    releaseNotes.forEach(note => {
        // Fallback for custom or unknown categories
        const category = note.type;
        if (counts.hasOwnProperty(category)) {
            counts[category]++;
        }
    });
    
    // Assign count numbers to DOM badges
    document.getElementById('count-all').textContent = counts.all;
    document.getElementById('count-feature').textContent = counts.Feature;
    document.getElementById('count-announcement').textContent = counts.Announcement;
    document.getElementById('count-issue').textContent = counts.Issue;
    document.getElementById('count-breaking').textContent = counts.Breaking;
    document.getElementById('count-change').textContent = counts.Change;
}

// Filter, Sort and Render Notes Grid
function renderNotes() {
    // 1. Filter
    let filtered = releaseNotes.filter(note => {
        // Filter by category tab
        if (activeCategory !== 'all' && note.type !== activeCategory) {
            return false;
        }
        
        // Filter by search query
        if (searchQuery) {
            const matchText = (note.text || '').toLowerCase();
            const matchDate = (note.date || '').toLowerCase();
            const matchType = (note.type || '').toLowerCase();
            return matchText.includes(searchQuery) || matchDate.includes(searchQuery) || matchType.includes(searchQuery);
        }
        
        return true;
    });
    
    // 2. Sort
    filtered.sort((a, b) => {
        // Parse date strings, e.g. "June 15, 2026"
        const dateA = new Date(a.date);
        const dateB = new Date(b.date);
        
        // If date conversion is invalid, fallback to simple string comparison
        if (isNaN(dateA) || isNaN(dateB)) {
            return sortOrder === 'desc' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
        }
        
        return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
    });
    
    // 3. Render HTML
    releaseNotesGrid.innerHTML = '';
    
    if (filtered.length === 0) {
        showEmpty(true);
        return;
    }
    
    showEmpty(false);
    
    filtered.forEach((note, index) => {
        const card = document.createElement('article');
        card.className = 'note-card';
        
        // Define color matching for different note types
        let accentColor = 'var(--text-muted)';
        if (note.type === 'Feature') accentColor = 'var(--color-feature)';
        else if (note.type === 'Issue') accentColor = 'var(--color-issue)';
        else if (note.type === 'Breaking') accentColor = 'var(--color-breaking)';
        else if (note.type === 'Announcement') accentColor = 'var(--color-announcement)';
        else if (note.type === 'Change') accentColor = 'var(--color-change)';
        
        card.style.setProperty('--card-accent-color', accentColor);
        
        // Prepare card HTML
        card.innerHTML = `
            <div class="card-header">
                <span class="badge badge-${note.type.toLowerCase()}">${note.type}</span>
                <div class="card-date-wrapper">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="card-date-icon" aria-hidden="true">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                        <line x1="16" y1="2" x2="16" y2="6"></line>
                        <line x1="8" y1="2" x2="8" y2="6"></line>
                        <line x1="3" y1="10" x2="21" y2="10"></line>
                    </svg>
                    <time datetime="${new Date(note.date).toISOString().slice(0, 10)}">${note.date}</time>
                </div>
            </div>
            <div class="card-body">
                ${note.html}
            </div>
            <div class="card-actions">
                <button class="btn btn-primary btn-sm btn-tweet-trigger" title="Tweet about this update">
                    <svg viewBox="0 0 24 24" fill="currentColor" style="width: 14px; height: 14px;">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                    </svg>
                    <span>Tweet</span>
                </button>
                <button class="btn btn-secondary btn-sm btn-icon-only btn-copy" title="Copy link to clipboard" aria-label="Copy note link">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
                        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
                    </svg>
                </button>
                <a href="${note.link}" target="_blank" class="btn btn-secondary btn-sm btn-icon-only" title="Open official release notes page" aria-label="Open in official documentation">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                        <polyline points="15 3 21 3 21 9"></polyline>
                        <line x1="10" y1="14" x2="21" y2="3"></line>
                    </svg>
                </a>
            </div>
        `;
        
        // Add event listeners inside the dynamically generated card
        card.querySelector('.btn-tweet-trigger').addEventListener('click', () => openTweetModal(note));
        card.querySelector('.btn-copy').addEventListener('click', () => copyToClipboard(note.link));
        
        releaseNotesGrid.appendChild(card);
    });
}

// Reset filters back to default
function resetAllFilters() {
    searchInput.value = '';
    searchQuery = '';
    clearSearchBtn.style.display = 'none';
    
    document.querySelectorAll('.filter-tab').forEach(tab => {
        tab.classList.remove('active');
        if (tab.getAttribute('data-category') === 'all') {
            tab.classList.add('active');
        }
    });
    
    activeCategory = 'all';
    renderNotes();
}

// Modal management: Pre-populate and Open
function openTweetModal(note) {
    // 1. Badge & Header Preview
    modalNoteBadge.textContent = note.type;
    modalNoteBadge.className = `preview-badge badge-${note.type.toLowerCase()}`;
    modalNoteDate.textContent = note.date;
    
    // 2. Body text preview
    modalNoteSnippet.textContent = note.text;
    
    // 3. Compose pre-filled text (optimized characters)
    const url = note.link || "https://docs.cloud.google.com/bigquery/docs/release-notes";
    const prefix = `BigQuery Release (${note.date}) - ${note.type}:\n`;
    const suffix = `\n\nRead more: ${url}`;
    
    // Calculate safe budget for description text
    // 280 (max tweet length) - prefix length - 24 (shortened URL representation) - 5 (newlines & margins)
    const maxDescLength = 280 - prefix.length - 24 - 5;
    
    let trimmedDesc = note.text;
    if (trimmedDesc.length > maxDescLength) {
        trimmedDesc = trimmedDesc.substring(0, maxDescLength - 3) + '...';
    }
    
    tweetTextarea.value = `${prefix}${trimmedDesc}${suffix}`;
    
    // Update character limit display
    updateTweetCharacterCount();
    
    // Open Dialog Modal
    tweetModal.showModal();
}

// Character limit counter for Twitter/X
function updateTweetCharacterCount() {
    const text = tweetTextarea.value;
    
    // Twitter/X counts all URLs as 23 characters using its t.co shortener.
    const urlRegex = /https?:\/\/[^\s]+/g;
    const textWithShortUrls = text.replace(urlRegex, "12345678901234567890123");
    
    const count = textWithShortUrls.length;
    charCounter.textContent = count;
    
    // Clear previous feedback classes
    charCounterWrapper.classList.remove('warning', 'exceeded');
    publishTweetBtn.disabled = false;
    
    if (count > 280) {
        charCounterWrapper.classList.add('exceeded');
        publishTweetBtn.disabled = true;
    } else if (count > 250) {
        charCounterWrapper.classList.add('warning');
    }
}

// Redirect and publish on X/Twitter
function publishTweet() {
    const tweetText = tweetTextarea.value;
    const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
    
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
    tweetModal.close();
}

// Copies text link to clipboard
function copyToClipboard(text) {
    navigator.clipboard.writeText(text)
        .then(() => showToast("Direct release link copied to clipboard!"))
        .catch(err => {
            console.error("Copy failed:", err);
            showToast("Failed to copy link.");
        });
}

// Toast notification helper
let toastTimeout;
function showToast(message) {
    toastMessage.textContent = message;
    toast.classList.add('show');
    
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
        toast.classList.remove('show');
    }, 2500);
}

// UI State Switchers
function showLoading(visible) {
    loadingState.style.display = visible ? 'flex' : 'none';
}

function showError(visible) {
    errorState.style.display = visible ? 'flex' : 'none';
}

function showEmpty(visible) {
    emptyState.style.display = visible ? 'flex' : 'none';
}
