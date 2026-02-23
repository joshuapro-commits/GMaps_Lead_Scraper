const scrapeBtn = document.getElementById('scrapeBtn');
const exportCsv = document.getElementById('exportCsv');
const copyBtn = document.getElementById('copyBtn');
const status = document.getElementById('status');
const results = document.getElementById('results');
const count = document.getElementById('count');
const noWebsiteCount = document.getElementById('noWebsiteCount');
const dataDiv = document.getElementById('data');
const applyFiltersBtn = document.getElementById('applyFilters');
const resetFiltersBtn = document.getElementById('resetFilters');
const filterNoWebsite = document.getElementById('filterNoWebsite');
const minRating = document.getElementById('minRating');

let scrapedData = [];
let filteredData = [];

scrapeBtn.addEventListener('click', async () => {
  try {
    status.textContent = 'Scraping...';
    
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (!tab.url.includes('google.com/maps')) {
      status.textContent = 'Please open Google Maps first!';
      return;
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: scrapePage
    });
    
    if (results && results[0] && results[0].result) {
      scrapedData = results[0].result;
      filteredData = scrapedData;
      displayResults(filteredData);
    } else {
      status.textContent = 'No results found. Try scrolling on Google Maps first.';
    }
  } catch (error) {
    status.textContent = 'Error: ' + error.message;
  }
});

function scrapePage() {
  const leads = [];
  
  const items = document.querySelectorAll('div[role="article"], a[href*="/maps/place/"]');
  
  items.forEach(item => {
    const nameEl = item.querySelector('[class*="fontHeadlineSmall"], [class*="fontHeadline"], .qBF1Pd') || 
                   item.querySelector('div[role="heading"]');
    
    if (!nameEl) return;
    
    const name = nameEl.textContent.trim();
    if (!name) return;
    
    const ratingEl = item.querySelector('[role="img"][aria-label*="star"]');
    const ratingText = ratingEl ? ratingEl.getAttribute('aria-label') : '';
    const rating = ratingText.match(/[\d\.]+/) ? ratingText.match(/[\d\.]+/)[0] : '';
    
    let phone = '';
    const phoneButtons = item.querySelectorAll('button[data-item-id*="phone"], button[aria-label*="Phone"], button[data-tooltip*="phone"]');
    if (phoneButtons.length > 0) {
      phoneButtons.forEach(btn => {
        const ariaLabel = btn.getAttribute('aria-label') || '';
        const dataTooltip = btn.getAttribute('data-tooltip') || '';
        const btnText = btn.textContent || '';
        const combinedText = ariaLabel + ' ' + dataTooltip + ' ' + btnText;
        const phoneMatch = combinedText.match(/[\+]?[\(]?[0-9]{1,4}[\)]?[\s\-\.]?[\(]?[0-9]{1,4}[\)]?[\s\-\.][0-9]{1,4}[\s\-\.][0-9]{1,9}/);
        if (phoneMatch && phoneMatch[0].length > phone.length) {
          phone = phoneMatch[0].trim();
        }
      });
    }
    
    if (!phone) {
      const allText = item.innerText || '';
      const phoneMatch = allText.match(/[\+]?[\(]?[0-9]{1,4}[\)]?[\s\-\.]?[\(]?[0-9]{1,4}[\)]?[\s\-\.][0-9]{1,4}[\s\-\.][0-9]{1,9}/);
      if (phoneMatch) phone = phoneMatch[0].trim();
    }
    
    let owner = '';
    const ownerEl = item.querySelector('[aria-label*="Owner"], [aria-label*="Owned by"]');
    if (ownerEl) {
      owner = ownerEl.textContent.trim();
    } else {
      const allText = item.innerText || '';
      const ownerMatch = allText.match(/Owner[:\s]+([A-Za-z\s]+)/i);
      if (ownerMatch) owner = ownerMatch[1].trim();
    }
    
    let website = '';
    let googleMapsLink = '';
    const links = item.querySelectorAll('a[href]');
    links.forEach(link => {
      const href = link.href;
      if (href.includes('/maps/place/')) {
        googleMapsLink = href;
      }
      if (href && !href.includes('google.com') && !href.includes('maps.app')) {
        website = href;
      }
    });
    
    if (!website && googleMapsLink) {
      website = googleMapsLink;
    }
    
    leads.push({
      name: name,
      owner: owner,
      phone: phone,
      website: website,
      rating: rating
    });
  });
  
  return leads;
}

function displayResults(data) {
  if (data.length === 0) {
    status.textContent = 'No results found. Try scrolling on Google Maps first.';
    return;
  }
  
  const noWebsite = data.filter(lead => !lead.website || lead.website.includes('google.com/maps')).length;
  
  status.textContent = 'Scraping complete!';
  results.style.display = 'block';
  count.textContent = data.length;
  noWebsiteCount.textContent = noWebsite;
  
  let html = '<table><tr><th>Business Name</th><th>Owner</th><th>Phone Number</th><th>Website</th><th>Rating</th></tr>';
  data.forEach(lead => {
    const websiteDisplay = lead.website ? `<a href="${lead.website}" target="_blank">${lead.website}</a>` : '';
    html += `<tr>
      <td>${lead.name}</td>
      <td>${lead.owner}</td>
      <td>${lead.phone}</td>
      <td>${websiteDisplay}</td>
      <td>${lead.rating}</td>
    </tr>`;
  });
  html += '</table>';
  dataDiv.innerHTML = html;
}

exportCsv.addEventListener('click', () => {
  const headers = ['Business Name', 'Owner', 'Phone Number', 'Website', 'Rating'];
  
  const csvRows = [headers.join(',')];
  
  filteredData.forEach(lead => {
    const row = [
      `"${(lead.name || '').replace(/"/g, '""')}"`,
      `"${(lead.owner || '').replace(/"/g, '""')}"`,
      `"${(lead.phone || '').replace(/"/g, '""')}"`,
      `"${(lead.website || '').replace(/"/g, '""')}"`,
      `"${(lead.rating || '').toString().replace(/"/g, '""')}"`
    ];
    csvRows.push(row.join(','));
  });
  
  const csvContent = csvRows.join('\r\n');
  const BOM = '\uFEFF';
  const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `google_maps_leads_${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  status.textContent = 'CSV exported successfully!';
});

copyBtn.addEventListener('click', () => {
  navigator.clipboard.writeText(JSON.stringify(scrapedData, null, 2));
  status.textContent = 'Copied to clipboard!';
});

applyFiltersBtn.addEventListener('click', () => {
  console.log('Apply filters clicked');
  console.log('Total data:', scrapedData.length);
  console.log('No website checked:', filterNoWebsite.checked);
  console.log('Min rating:', minRating.value);
  
  filteredData = scrapedData.filter(lead => {
    // Filter by no website
    if (filterNoWebsite.checked) {
      const hasRealWebsite = lead.website && !lead.website.includes('google.com/maps');
      if (hasRealWebsite) {
        return false;
      }
    }
    
    // Filter by minimum rating
    if (minRating.value) {
      const minRatingValue = parseFloat(minRating.value);
      const leadRating = parseFloat(lead.rating) || 0;
      if (leadRating < minRatingValue) {
        return false;
      }
    }
    
    return true;
  });
  
  console.log('Filtered data:', filteredData.length);
  displayResults(filteredData);
  status.textContent = `Filtered: ${filteredData.length} of ${scrapedData.length} results`;
});

resetFiltersBtn.addEventListener('click', () => {
  filterNoWebsite.checked = false;
  minRating.value = '';
  filteredData = scrapedData;
  displayResults(filteredData);
  status.textContent = 'Filters reset';
});
