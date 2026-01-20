class MenuManager {
    constructor() {
        this.currentPage = 1;
        this.itemsPerPage = 12;
        this.currentFilter = 'all';
        this.currentCategory = 'all';
        this.currentSort = 'name';
        this.currentSearch = '';
        this.menuItems = [];
        this.selectedItemId = null;
        this.apiBaseUrl = 'http://localhost:5000/api';
        this.apiProductMap = new Map();
        
        this.init();
    }
    
    init() {
        this.loadMenuItems();
        this.setupEventListeners();
        this.updateSummary();
        this.syncWithAPI();
        
        const priceInput = document.getElementById('itemPrice');
        const costInput = document.getElementById('itemCost');
        if (priceInput && costInput) {
            priceInput.addEventListener('input', () => this.calculateProfit());
            costInput.addEventListener('input', () => this.calculateProfit());
        }
    }
    
    async syncWithAPI() {
        try {
            const response = await this.apiRequest('GET', '/products');
            if (response.success && response.data) {
                response.data.forEach(apiProduct => {
                    const localItem = this.menuItems.find(item => 
                        item.name === apiProduct.name || 
                        item.apiId === apiProduct._id
                    );
                    if (localItem) {
                        this.apiProductMap.set(localItem.id, apiProduct._id);
                        localItem.apiId = apiProduct._id;
                    }
                });
                
                this.saveMenuItems();
            }
        } catch (error) {
            console.error('API sync failed:', error);
            this.showNotification('Unable to sync with server. Working offline.', 'warning');
        }
    }
    
    async apiRequest(method, endpoint, data = null) {
        try {
            const options = {
                method: method,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token') || ''}`
                }
            };
            
            if (data) {
                options.body = JSON.stringify(data);
            }
            
            const response = await fetch(`${this.apiBaseUrl}${endpoint}`, options);
            const result = await response.json();
            
            if (!response.ok) {
                throw new Error(result.message || 'API request failed');
            }
            
            return result;
        } catch (error) {
            console.error('API Request Error:', error);
            throw error;
        }
    }
    
    loadMenuItems() {
        const storedItems = localStorage.getItem('menuItems');
        if (storedItems) {
            this.menuItems = JSON.parse(storedItems);
        } else {
            this.menuItems = [];
        }
        
        this.renderMenuGrid();
    }
    
    saveMenuItems() {
        localStorage.setItem('menuItems', JSON.stringify(this.menuItems));
    }
    
    setupEventListeners() {
        let searchTimeout;
        const searchInput = document.getElementById('menuSearchInput');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                clearTimeout(searchTimeout);
                searchTimeout = setTimeout(() => {
                    this.searchMenu(e.target.value);
                }, 300);
            });
        }
        
        const addForm = document.getElementById('addDishForm');
        if (addForm) {
            addForm.addEventListener('submit', (e) => this.handleAddItem(e));
        }
        
        document.addEventListener('orderStatusUpdate', (e) => {
            this.handleOrderUpdate(e.detail);
        });
    }
    
    calculateProfit() {
        const price = parseFloat(document.getElementById('itemPrice').value) || 0;
        const cost = parseFloat(document.getElementById('itemCost').value) || 0;
        const profit = price - cost;
        const margin = price > 0 ? ((profit / price) * 100).toFixed(1) : 0;
        
        const profitEl = document.getElementById('profitPreview');
        const marginEl = document.getElementById('marginPreview');
        if (profitEl) profitEl.textContent = profit.toFixed(2);
        if (marginEl) marginEl.textContent = `${margin}%`;
    }
    
    filterMenu() {
        this.currentFilter = document.getElementById('menuFilter').value;
        this.currentCategory = document.getElementById('categoryFilter').value;
        this.currentPage = 1;
        this.renderMenuGrid();
    }
    
    sortMenu() {
        this.currentSort = document.getElementById('sortFilter').value;
        this.renderMenuGrid();
    }
    
    searchMenu(query) {
        this.currentSearch = query.toLowerCase();
        this.currentPage = 1;
        this.renderMenuGrid();
    }
    
    clearSearch() {
        const searchInput = document.getElementById('menuSearchInput');
        if (searchInput) searchInput.value = '';
        this.searchMenu('');
    }
    
    getFilteredItems() {
        let filtered = [...this.menuItems];
        
        if (this.currentSearch) {
            filtered = filtered.filter(item => 
                item.name.toLowerCase().includes(this.currentSearch) ||
                item.description.toLowerCase().includes(this.currentSearch) ||
                item.category.toLowerCase().includes(this.currentSearch)
            );
        }
        
        if (this.currentCategory !== 'all') {
            filtered = filtered.filter(item => item.category === this.currentCategory);
        }
        
        switch (this.currentFilter) {
            case 'active':
                filtered = filtered.filter(item => item.status === 'active');
                break;
            case 'slow':
                filtered = filtered.filter(item => item.sales < 10);
                break;
            case 'new':
                filtered = filtered.filter(item => item.status === 'new');
                break;
            case 'outofstock':
                filtered = filtered.filter(item => item.stock <= 0);
                break;
            case 'inactive':
                filtered = filtered.filter(item => item.status === 'inactive');
                break;
        }
        
        filtered.sort((a, b) => {
            switch (this.currentSort) {
                case 'name':
                    return a.name.localeCompare(b.name);
                case 'price-asc':
                    return a.price - b.price;
                case 'price-desc':
                    return b.price - a.price;
                case 'sales':
                    return b.sales - a.sales;
                case 'profit':
                    return b.profitMargin - a.profitMargin;
                case 'stock':
                    return b.stock - a.stock;
                default:
                    return 0;
            }
        });
        
        return filtered;
    }
    
    renderMenuGrid() {
        const filteredItems = this.getFilteredItems();
        const startIndex = (this.currentPage - 1) * this.itemsPerPage;
        const endIndex = startIndex + this.itemsPerPage;
        const pageItems = filteredItems.slice(startIndex, endIndex);
        
        const menuGrid = document.getElementById('menuGrid');
        if (!menuGrid) return;
        
        if (filteredItems.length === 0) {
            menuGrid.innerHTML = `
                <div class="no-results">
                    <i class="fas fa-search"></i>
                    <p>No menu items found</p>
                </div>
            `;
            this.updatePagination(filteredItems.length);
            return;
        }
        
        menuGrid.innerHTML = pageItems.map(item => this.createMenuItemCard(item)).join('');
        this.updatePagination(filteredItems.length);
    }
    
    createMenuItemCard(item) {
        const badge = this.getBadge(item);
        const profitColor = item.profitMargin > 60 ? 'success' : item.profitMargin > 40 ? 'warning' : 'danger';
        const stockStatus = this.getStockStatus(item);
        
        return `
            <div class="menu-item-card" data-id="${item.id}" data-api-id="${item.apiId || ''}">
                <div class="menu-item-header">
                    ${badge}
                    <span class="item-price">₱${item.price.toFixed(2)}</span>
                    ${stockStatus}
                </div>
                <div class="menu-item-body">
                    <h4>${item.name}</h4>
                    <p class="item-category">
                        <i class="fas fa-tag"></i> ${this.formatCategory(item.category)}
                    </p>
                    <p class="item-desc">${item.description}</p>
                    <div class="item-stats">
                        <span class="stat">
                            <i class="fas fa-chart-line"></i> ${item.sales} sold
                        </span>
                        <span class="stat ${profitColor}">
                            <i class="fas fa-percentage"></i> ${item.profitMargin.toFixed(1)}% margin
                        </span>
                        <span class="stat">
                            <i class="fas fa-box"></i> ${item.stock || 0} in stock
                        </span>
                    </div>
                </div>
                <div class="menu-item-footer">
                    <span class="sales-data">
                        Added: ${this.formatDate(item.createdAt)}
                        ${item.apiId ? '<i class="fas fa-sync-alt" title="Synced with server"></i>' : ''}
                    </span>
                    <div class="item-actions">
                        <button class="btn-edit" onclick="menuManager.editMenuItem(${item.id})">
                            <i class="fas fa-edit"></i> Edit
                        </button>
                        <button class="btn-sync" onclick="menuManager.syncItem(${item.id})" ${item.apiId ? 'style="display:none"' : ''}>
                            <i class="fas fa-sync"></i> Sync
                        </button>
                        <button class="btn-delete" onclick="menuManager.showDeleteModal(${item.id})">
                            <i class="fas fa-trash"></i> Remove
                        </button>
                    </div>
                </div>
            </div>
        `;
    }
    
    getBadge(item) {
        if (item.isFeatured) {
            return '<span class="item-badge star"><i class="fas fa-star"></i> Featured</span>';
        }
        if (item.status === 'new') {
            return '<span class="item-badge new"><i class="fas fa-certificate"></i> New</span>';
        }
        if (item.sales < 10 && item.status !== 'new') {
            return '<span class="item-badge warning"><i class="fas fa-exclamation-triangle"></i> Low Sales</span>';
        }
        if (item.stock <= 5 && item.stock > 0) {
            return '<span class="item-badge warning"><i class="fas fa-exclamation-triangle"></i> Low Stock</span>';
        }
        if (item.stock === 0) {
            return '<span class="item-badge danger"><i class="fas fa-times-circle"></i> Out of Stock</span>';
        }
        return '';
    }
    
    getStockStatus(item) {
        if (item.stock === 0) {
            return '<span class="stock-status out">Out of Stock</span>';
        } else if (item.stock <= 5) {
            return '<span class="stock-status low">Low Stock</span>';
        } else if (item.stock > 50) {
            return '<span class="stock-status high">In Stock</span>';
        }
        return '';
    }
    
    formatCategory(category) {
        const categories = {
            meal: 'Rice Meals',
            drinks: 'Drinks',
            coffee: 'Coffee',
            snacks: 'Snacks',
            special: 'Specials',
            dessert: 'Desserts'
        };
        return categories[category] || category;
    }
    
    formatDate(dateString) {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    }
    
    updatePagination(totalItems) {
        const totalPages = Math.ceil(totalItems / this.itemsPerPage);
        const currentPage = this.currentPage;
        
        const currentPageEl = document.getElementById('currentPage');
        const totalPagesEl = document.getElementById('totalPages');
        if (currentPageEl) currentPageEl.textContent = currentPage;
        if (totalPagesEl) totalPagesEl.textContent = totalPages;
        
        const prevBtn = document.querySelector('.page-btn:first-child');
        const nextBtn = document.querySelector('.page-btn:last-child');
        
        if (prevBtn) prevBtn.disabled = currentPage === 1;
        if (nextBtn) nextBtn.disabled = currentPage === totalPages || totalPages === 0;
    }
    
    changePage(direction) {
        const totalItems = this.getFilteredItems().length;
        const totalPages = Math.ceil(totalItems / this.itemsPerPage);
        const newPage = this.currentPage + direction;
        
        if (newPage >= 1 && newPage <= totalPages) {
            this.currentPage = newPage;
            this.renderMenuGrid();
        }
    }
    
    updateSummary() {
        const totalItems = this.menuItems.length;
        const topSellers = this.menuItems.filter(item => item.sales > 50).length;
        const needReview = this.menuItems.filter(item => item.sales < 10 && item.status === 'active').length;
        const outOfStock = this.menuItems.filter(item => item.stock === 0 && item.status === 'active').length;
        
        let avgMargin = 0;
        let topItem = null;
        let bestProfitItem = null;
        
        if (totalItems > 0) {
            avgMargin = this.menuItems.reduce((sum, item) => sum + item.profitMargin, 0) / totalItems;
            topItem = this.menuItems.reduce((prev, current) => 
                (prev.sales > current.sales) ? prev : current, this.menuItems[0]
            );
            bestProfitItem = this.menuItems.reduce((prev, current) => 
                (prev.profitMargin > current.profitMargin) ? prev : current, this.menuItems[0]
            );
        }
        
        const updateElement = (id, value) => {
            const el = document.getElementById(id);
            if (el) el.textContent = value;
        };
        
        updateElement('totalMenuItems', totalItems);
        updateElement('topSellers', topSellers);
        updateElement('bestProfitMargin', totalItems > 0 ? avgMargin.toFixed(1) + '%' : '0%');
        updateElement('needReview', needReview);
        updateElement('outOfStock', outOfStock);
        updateElement('topItemName', topItem ? topItem.name.substring(0, 15) + '...' : '-');
        updateElement('bestProfitItem', bestProfitItem ? bestProfitItem.name.substring(0, 15) + '...' : '-');
    }
    
    showAddDishModal() {
        const modal = document.getElementById('addDishModal');
        if (modal) modal.style.display = 'flex';
        
        const nameInput = document.getElementById('itemName');
        if (nameInput) nameInput.focus();
        
        const profitEl = document.getElementById('profitPreview');
        const marginEl = document.getElementById('marginPreview');
        if (profitEl) profitEl.textContent = '0.00';
        if (marginEl) marginEl.textContent = '0%';
    }
    
    closeAddModal() {
        const modal = document.getElementById('addDishModal');
        if (modal) modal.style.display = 'none';
        
        const form = document.getElementById('addDishForm');
        if (form) form.reset();
        
        this.calculateProfit();
    }
    
    async handleAddItem(event) {
        event.preventDefault();
        
        try {
            const nameInput = document.getElementById('itemName');
            const priceInput = document.getElementById('itemPrice');
            const costInput = document.getElementById('itemCost');
            const categoryInput = document.getElementById('itemCategory');
            const statusInput = document.getElementById('itemStatus');
            const descInput = document.getElementById('itemDescription');
            const featuredInput = document.getElementById('itemFeatured');
            const stockInput = document.getElementById('itemStock');
            
            if (!nameInput || !priceInput || !costInput || !categoryInput || !statusInput || !descInput) {
                this.showNotification('Form elements not found', 'error');
                return;
            }
            
            const newItem = {
                name: nameInput.value.trim(),
                price: parseFloat(priceInput.value),
                cost: parseFloat(costInput.value),
                category: categoryInput.value,
                status: statusInput.value,
                description: descInput.value.trim(),
                isFeatured: featuredInput ? featuredInput.checked : false,
                stock: stockInput ? parseInt(stockInput.value) || 0 : 0,
                sales: 0,
                profitMargin: 0,
                createdAt: new Date().toISOString().split('T')[0]
            };
            
            if (!newItem.name) {
                this.showNotification('Please enter item name', 'warning');
                return;
            }
            
            if (newItem.price <= 0 || newItem.cost < 0) {
                this.showNotification('Please enter valid price and cost values', 'warning');
                return;
            }
            
            if (newItem.cost > newItem.price) {
                this.showNotification('Cost cannot be higher than selling price', 'warning');
                return;
            }
            
            if (!newItem.description) {
                this.showNotification('Please enter item description', 'warning');
                return;
            }
            
            if (newItem.stock < 0) {
                this.showNotification('Stock cannot be negative', 'warning');
                return;
            }
            
            newItem.profitMargin = parseFloat(((newItem.price - newItem.cost) / newItem.price * 100).toFixed(1));
            newItem.id = Date.now();
            
            this.menuItems.unshift(newItem);
            this.saveMenuItems();
            
            try {
                const apiProduct = {
                    name: newItem.name,
                    description: newItem.description,
                    price: newItem.price,
                    cost: newItem.cost,
                    category: newItem.category,
                    status: newItem.status,
                    stock: newItem.stock,
                    isFeatured: newItem.isFeatured,
                    profitMargin: newItem.profitMargin
                };
                
                const response = await this.apiRequest('POST', '/products', apiProduct);
                
                if (response.success && response.data) {
                    newItem.apiId = response.data._id;
                    this.apiProductMap.set(newItem.id, response.data._id);
                    this.saveMenuItems();
                    this.showNotification('Menu item added and synced with server!', 'success');
                }
            } catch (apiError) {
                console.warn('API sync failed, saving locally only:', apiError);
                this.showNotification('Menu item added locally. Server sync failed.', 'warning');
            }
            
            this.renderMenuGrid();
            this.updateSummary();
            this.closeAddModal();
            
        } catch (error) {
            console.error('Error adding menu item:', error);
            this.showNotification('Error adding menu item. Please try again.', 'error');
        }
    }
    
    async syncItem(id) {
        try {
            const item = this.menuItems.find(item => item.id === id);
            if (!item) {
                this.showNotification('Item not found', 'warning');
                return;
            }
            
            this.showNotification('Syncing with server...', 'info');
            
            const apiProduct = {
                name: item.name,
                description: item.description,
                price: item.price,
                cost: item.cost,
                category: item.category,
                status: item.status,
                stock: item.stock,
                isFeatured: item.isFeatured,
                profitMargin: item.profitMargin
            };
            
            let response;
            if (item.apiId) {
                response = await this.apiRequest('PUT', `/products/${item.apiId}`, apiProduct);
            } else {
                response = await this.apiRequest('POST', '/products', apiProduct);
            }
            
            if (response.success) {
                item.apiId = response.data._id;
                this.apiProductMap.set(item.id, response.data._id);
                this.saveMenuItems();
                this.renderMenuGrid();
                this.showNotification('Item synced with server successfully!', 'success');
            }
        } catch (error) {
            console.error('Sync failed:', error);
            this.showNotification('Failed to sync with server. Check connection.', 'error');
        }
    }
    
    editMenuItem(id) {
        const item = this.menuItems.find(item => item.id === id);
        if (!item) return;
        
        const editModal = document.getElementById('editModal');
        if (!editModal) return;
        
        editModal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3><i class="fas fa-edit"></i> Edit Menu Item</h3>
                    <button class="close-modal" onclick="this.closest('.menu-modal').style.display='none'">&times;</button>
                </div>
                <div class="modal-body">
                    <form id="editDishForm" onsubmit="menuManager.handleEditItem(event, ${id})">
                        <div class="form-group">
                            <label>Item Name</label>
                            <input type="text" value="${item.name.replace(/"/g, '&quot;')}" required>
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label>Price (₱)</label>
                                <input type="number" value="${item.price}" step="0.01" required>
                            </div>
                            <div class="form-group">
                                <label>Cost (₱)</label>
                                <input type="number" value="${item.cost}" step="0.01" required>
                            </div>
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label>Category</label>
                                <select>
                                    <option value="meal" ${item.category === 'meal' ? 'selected' : ''}>Rice Meals</option>
                                    <option value="drinks" ${item.category === 'drinks' ? 'selected' : ''}>Drinks</option>
                                    <option value="coffee" ${item.category === 'coffee' ? 'selected' : ''}>Coffee</option>
                                    <option value="snacks" ${item.category === 'snacks' ? 'selected' : ''}>Snacks</option>
                                    <option value="special" ${item.category === 'special' ? 'selected' : ''}>Specials</option>
                                    <option value="dessert" ${item.category === 'dessert' ? 'selected' : ''}>Desserts</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Status</label>
                                <select>
                                    <option value="active" ${item.status === 'active' ? 'selected' : ''}>Active</option>
                                    <option value="inactive" ${item.status === 'inactive' ? 'selected' : ''}>Inactive</option>
                                    <option value="new" ${item.status === 'new' ? 'selected' : ''}>New Arrival</option>
                                </select>
                            </div>
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label>Stock Quantity</label>
                                <input type="number" value="${item.stock || 0}" min="0">
                            </div>
                            <div class="form-group">
                                <label>Sales Count</label>
                                <input type="number" value="${item.sales}" min="0" readonly>
                            </div>
                        </div>
                        <div class="form-group">
                            <label>Description</label>
                            <textarea rows="3">${item.description.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</textarea>
                        </div>
                        <div class="form-group">
                            <label>
                                <input type="checkbox" ${item.isFeatured ? 'checked' : ''}>
                                Mark as Featured Item
                            </label>
                        </div>
                        ${item.apiId ? `
                        <div class="form-group">
                            <label>
                                <i class="fas fa-sync-alt"></i> Synced with server
                                <small>API ID: ${item.apiId.substring(0, 8)}...</small>
                            </label>
                        </div>
                        ` : ''}
                        <div class="form-actions">
                            <button type="button" class="btn-cancel" onclick="this.closest('.menu-modal').style.display='none'">Cancel</button>
                            <button type="submit" class="btn-save">Save Changes</button>
                            ${!item.apiId ? `<button type="button" class="btn-sync" onclick="menuManager.syncItem(${id})">Sync to Server</button>` : ''}
                        </div>
                    </form>
                </div>
            </div>
        `;
        
        editModal.style.display = 'flex';
    }
    
    async handleEditItem(event, id) {
        event.preventDefault();
        
        try {
            const form = event.target;
            
            const updatedItem = {
                name: form.querySelector('input[type="text"]').value.trim(),
                price: parseFloat(form.querySelector('input[type="number"]:first-of-type').value),
                cost: parseFloat(form.querySelectorAll('input[type="number"]')[1].value),
                category: form.querySelector('select:first-of-type').value,
                status: form.querySelectorAll('select')[1].value,
                stock: parseInt(form.querySelectorAll('input[type="number"]')[2].value) || 0,
                description: form.querySelector('textarea').value.trim(),
                isFeatured: form.querySelector('input[type="checkbox"]').checked
            };
            
            if (updatedItem.price <= 0 || updatedItem.cost < 0) {
                this.showNotification('Please enter valid price and cost values', 'warning');
                return;
            }
            
            if (updatedItem.cost > updatedItem.price) {
                this.showNotification('Cost cannot be higher than selling price', 'warning');
                return;
            }
            
            if (updatedItem.stock < 0) {
                this.showNotification('Stock cannot be negative', 'warning');
                return;
            }
            
            const index = this.menuItems.findIndex(item => item.id === id);
            if (index !== -1) {
                const oldItem = this.menuItems[index];
                const updatedData = {
                    ...oldItem,
                    ...updatedItem,
                    profitMargin: parseFloat(((updatedItem.price - updatedItem.cost) / updatedItem.price * 100).toFixed(1))
                };
                
                this.menuItems[index] = updatedData;
                this.saveMenuItems();
                
                if (oldItem.apiId) {
                    try {
                        await this.apiRequest('PUT', `/products/${oldItem.apiId}`, {
                            name: updatedItem.name,
                            description: updatedItem.description,
                            price: updatedItem.price,
                            cost: updatedItem.cost,
                            category: updatedItem.category,
                            status: updatedItem.status,
                            stock: updatedItem.stock,
                            isFeatured: updatedItem.isFeatured
                        });
                        this.showNotification('Menu item updated and synced with server!', 'success');
                    } catch (apiError) {
                        this.showNotification('Updated locally. Server sync failed.', 'warning');
                    }
                } else {
                    this.showNotification('Menu item updated locally', 'success');
                }
                
                this.renderMenuGrid();
                this.updateSummary();
                const editModal = document.getElementById('editModal');
                if (editModal) editModal.style.display = 'none';
            }
        } catch (error) {
            console.error('Error updating item:', error);
            this.showNotification('Error updating menu item. Please try again.', 'error');
        }
    }
    
    async handleOrderUpdate(orderData) {
        try {
            if (orderData.items && Array.isArray(orderData.items)) {
                let anyUpdates = false;
                
                for (const orderItem of orderData.items) {
                    const menuItem = this.menuItems.find(item => 
                        item.apiId === orderItem.productId || 
                        item.name.toLowerCase() === orderItem.name.toLowerCase()
                    );
                    
                    if (menuItem) {
                        menuItem.sales = (menuItem.sales || 0) + orderItem.quantity;
                        
                        if (typeof menuItem.stock === 'number') {
                            menuItem.stock = Math.max(0, menuItem.stock - orderItem.quantity);
                        }
                        
                        anyUpdates = true;
                        
                        if (menuItem.apiId) {
                            try {
                                await this.apiRequest('PUT', `/products/${menuItem.apiId}`, {
                                    sales: menuItem.sales,
                                    stock: menuItem.stock
                                });
                            } catch (apiError) {
                                console.warn('Failed to sync order update:', apiError);
                            }
                        }
                    }
                }
                
                if (anyUpdates) {
                    this.saveMenuItems();
                    this.renderMenuGrid();
                    this.updateSummary();
                }
            }
        } catch (error) {
            console.error('Error processing order update:', error);
        }
    }
    
    showDeleteModal(id) {
        const item = this.menuItems.find(item => item.id === id);
        if (!item) return;
        
        this.selectedItemId = id;
        
        const deleteItemName = document.getElementById('deleteItemName');
        if (deleteItemName) deleteItemName.textContent = `"${item.name}"`;
        
        const deleteModal = document.getElementById('deleteModal');
        if (deleteModal) deleteModal.style.display = 'flex';
        
        const deleteWarning = document.getElementById('deleteWarning');
        if (deleteWarning) {
            deleteWarning.style.display = item.apiId ? 'block' : 'none';
        }
    }
    
    closeDeleteModal() {
        const deleteModal = document.getElementById('deleteModal');
        if (deleteModal) deleteModal.style.display = 'none';
        this.selectedItemId = null;
    }
    
    async confirmDelete() {
        if (!this.selectedItemId) return;
        
        try {
            const item = this.menuItems.find(item => item.id === this.selectedItemId);
            if (!item) return;
            
            if (item.apiId) {
                try {
                    await this.apiRequest('DELETE', `/products/${item.apiId}`);
                } catch (apiError) {
                    console.warn('Failed to delete from server:', apiError);
                    if (!confirm('Failed to delete from server. Delete locally only?')) {
                        return;
                    }
                }
            }
            
            const index = this.menuItems.findIndex(item => item.id === this.selectedItemId);
            if (index !== -1) {
                this.menuItems.splice(index, 1);
                this.apiProductMap.delete(this.selectedItemId);
                this.saveMenuItems();
                this.renderMenuGrid();
                this.updateSummary();
                this.closeDeleteModal();
                
                this.showNotification('Menu item deleted successfully!', 'warning');
            }
        } catch (error) {
            console.error('Error deleting item:', error);
            this.showNotification('Error deleting menu item. Please try again.', 'error');
        }
    }
    
    showPerformanceModal() {
        const modal = document.getElementById('performanceModal');
        if (modal) modal.style.display = 'flex';
        this.renderPerformanceCharts();
        this.renderPerformanceRecommendations();
    }
    
    closePerformanceModal() {
        const modal = document.getElementById('performanceModal');
        if (modal) modal.style.display = 'none';
    }
    
    switchPerformanceTab(tabName) {
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        
        document.querySelectorAll('.tab-btn').forEach(btn => {
            if (btn.textContent.toLowerCase() === tabName) {
                btn.classList.add('active');
            }
        });
        
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.remove('active');
        });
        
        const tabContent = document.getElementById(`${tabName}Tab`);
        if (tabContent) tabContent.classList.add('active');
    }
    
    renderPerformanceCharts() {
        if (this.menuItems.length === 0) {
            this.setEmptyPerformanceData();
            return;
        }
        
        const topItem = this.menuItems.reduce((a, b) => a.sales > b.sales ? a : b, this.menuItems[0]);
        const highMarginItem = this.menuItems.reduce((a, b) => a.profitMargin > b.profitMargin ? a : b, this.menuItems[0]);
        const avgMargin = this.menuItems.reduce((sum, item) => sum + item.profitMargin, 0) / this.menuItems.length;
        
        const categorySales = {};
        this.menuItems.forEach(item => {
            categorySales[item.category] = (categorySales[item.category] || 0) + item.sales;
        });
        
        let popularCategory = 'None';
        if (Object.keys(categorySales).length > 0) {
            popularCategory = Object.keys(categorySales).reduce((a, b) => 
                categorySales[a] > categorySales[b] ? a : b
            );
        }
        
        const totalRevenue = this.menuItems.reduce((sum, item) => sum + (item.price * item.sales), 0);
        const totalCost = this.menuItems.reduce((sum, item) => sum + (item.cost * item.sales), 0);
        const totalProfit = totalRevenue - totalCost;
        const avgDailySales = totalRevenue / 30;
        
        const updateElement = (id, value) => {
            const el = document.getElementById(id);
            if (el) el.textContent = value;
        };
        
        updateElement('topSellerItem', `${topItem.name} (${topItem.sales} sold)`);
        updateElement('avgDailySales', `₱${avgDailySales.toFixed(0)}`);
        updateElement('highestMarginItem', `${highMarginItem.name} (${highMarginItem.profitMargin.toFixed(1)}% margin)`);
        updateElement('avgMargin', `${avgMargin.toFixed(1)}%`);
        updateElement('popularCategory', this.formatCategory(popularCategory));
        updateElement('reviewItems', `${this.menuItems.filter(item => item.sales < 10 && item.status === 'active').length} items`);
        updateElement('totalProfit', `₱${totalProfit.toFixed(2)}`);
    }
    
    renderPerformanceRecommendations() {
        const recommendations = document.getElementById('recommendationsList');
        if (!recommendations) return;
        
        if (this.menuItems.length === 0) {
            recommendations.innerHTML = '<li>Add menu items to see performance data</li>';
            return;
        }
        
        let recommendationsHTML = '';
        const lowSalesItems = this.menuItems.filter(item => item.sales < 10 && item.status === 'active');
        const highProfitItems = this.menuItems.filter(item => item.profitMargin > 60);
        const inactiveItems = this.menuItems.filter(item => item.status === 'inactive');
        const outOfStockItems = this.menuItems.filter(item => item.stock === 0 && item.status === 'active');
        
        if (lowSalesItems.length > 0) {
            recommendationsHTML += `<li>Consider promoting "${lowSalesItems[0].name}" - low sales detected (${lowSalesItems[0].sales} sold)</li>`;
        }
        
        if (highProfitItems.length > 0) {
            const topProfitCategory = highProfitItems[0].category;
            const categoryItems = this.menuItems.filter(item => item.category === topProfitCategory);
            const avgMargin = categoryItems.reduce((sum, item) => sum + item.profitMargin, 0) / categoryItems.length;
            recommendationsHTML += `<li>"${this.formatCategory(topProfitCategory)}" category shows high profit margins (average ${avgMargin.toFixed(1)}%)</li>`;
        }
        
        if (inactiveItems.length > 0) {
            recommendationsHTML += `<li>Review ${inactiveItems.length} inactive items - consider reactivating or removing</li>`;
        }
        
        if (outOfStockItems.length > 0) {
            recommendationsHTML += `<li>Restock ${outOfStockItems.length} items that are out of stock</li>`;
        }
        
        if (this.menuItems.length < 10) {
            recommendationsHTML += '<li>Add more menu items to increase customer choice</li>';
        }
        
        const lowMarginItems = this.menuItems.filter(item => item.profitMargin < 20 && item.status === 'active');
        if (lowMarginItems.length > 0) {
            recommendationsHTML += `<li>Review "${lowMarginItems[0].name}" - low profit margin (${lowMarginItems[0].profitMargin.toFixed(1)}%)</li>`;
        }
        
        recommendations.innerHTML = recommendationsHTML || '<li>Menu performance is good. Keep up the good work!</li>';
    }
    
    setEmptyPerformanceData() {
        const elements = [
            'topSellerItem',
            'avgDailySales',
            'highestMarginItem',
            'avgMargin',
            'popularCategory',
            'reviewItems',
            'totalProfit'
        ];
        
        elements.forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                switch(id) {
                    case 'topSellerItem': el.textContent = 'No items'; break;
                    case 'avgDailySales': el.textContent = '₱0'; break;
                    case 'highestMarginItem': el.textContent = 'No items'; break;
                    case 'avgMargin': el.textContent = '0%'; break;
                    case 'popularCategory': el.textContent = 'None'; break;
                    case 'reviewItems': el.textContent = '0 items'; break;
                    case 'totalProfit': el.textContent = '₱0.00'; break;
                }
            }
        });
    }
    
    async exportMenu() {
        try {
            if (this.menuItems.length === 0) {
                this.showNotification('No menu items to export', 'warning');
                return;
            }
            
            this.showNotification('Preparing export...', 'info');
            
            const headers = ['ID', 'API ID', 'Name', 'Category', 'Price', 'Cost', 'Profit Margin', 'Sales', 'Stock', 'Status', 'Featured', 'Created Date', 'Description'];
            const csvRows = [];
            
            csvRows.push(headers.join(','));
            
            this.menuItems.forEach(item => {
                const row = [
                    item.id,
                    item.apiId || 'N/A',
                    `"${item.name.replace(/"/g, '""')}"`,
                    item.category,
                    item.price.toFixed(2),
                    item.cost.toFixed(2),
                    `${item.profitMargin.toFixed(1)}%`,
                    item.sales,
                    item.stock || 0,
                    item.status,
                    item.isFeatured ? 'Yes' : 'No',
                    item.createdAt,
                    `"${item.description.replace(/"/g, '""')}"`
                ];
                csvRows.push(row.join(','));
            });
            
            const csvString = csvRows.join('\n');
            const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            const url = URL.createObjectURL(blob);
            
            link.setAttribute('href', url);
            link.setAttribute('download', `menu_export_${new Date().toISOString().split('T')[0]}.csv`);
            link.style.visibility = 'hidden';
            
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            this.showNotification('Menu data exported to CSV successfully!', 'success');
            
            try {
                const backupData = {
                    exportDate: new Date().toISOString(),
                    itemCount: this.menuItems.length,
                    items: this.menuItems
                };
                
                await this.apiRequest('POST', '/backups/menu', backupData);
            } catch (backupError) {
                console.warn('Server backup failed:', backupError);
            }
            
        } catch (error) {
            console.error('Export failed:', error);
            this.showNotification('Error exporting data. Please try again.', 'error');
        }
    }
    
    showNotification(message, type = 'info') {
        const existingNotifications = document.querySelectorAll('.notification');
        existingNotifications.forEach(note => note.remove());
        
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.innerHTML = `
            <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'warning' ? 'exclamation-triangle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
            <span>${message}</span>
            <button class="close-notification">&times;</button>
        `;
        
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: ${type === 'success' ? '#d4edda' : type === 'warning' ? '#fff3cd' : type === 'error' ? '#f8d7da' : '#d1ecf1'};
            color: ${type === 'success' ? '#155724' : type === 'warning' ? '#856404' : type === 'error' ? '#721c24' : '#0c5460'};
            padding: 15px 20px;
            border-radius: 8px;
            border: 1px solid ${type === 'success' ? '#c3e6cb' : type === 'warning' ? '#ffeaa7' : type === 'error' ? '#f5c6cb' : '#bee5eb'};
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
            display: flex;
            align-items: center;
            gap: 10px;
            z-index: 3000;
            max-width: 400px;
            animation: slideIn 0.3s ease-out;
        `;
        
        document.body.appendChild(notification);
        
        const style = document.createElement('style');
        style.textContent = `
            @keyframes slideIn {
                from {
                    transform: translateX(100%);
                    opacity: 0;
                }
                to {
                    transform: translateX(0);
                    opacity: 1;
                }
            }
        `;
        document.head.appendChild(style);
        
        setTimeout(() => {
            if (notification.parentNode) {
                notification.style.animation = 'slideIn 0.3s ease-out reverse';
                setTimeout(() => notification.remove(), 300);
            }
        }, 5000);
        
        notification.querySelector('.close-notification').onclick = () => {
            notification.style.animation = 'slideIn 0.3s ease-out reverse';
            setTimeout(() => notification.remove(), 300);
        };
    }
    
    async bulkSync() {
        try {
            this.showNotification('Starting bulk sync with server...', 'info');
            
            const unsyncedItems = this.menuItems.filter(item => !item.apiId);
            let syncedCount = 0;
            let failedCount = 0;
            
            for (const item of unsyncedItems) {
                try {
                    const apiProduct = {
                        name: item.name,
                        description: item.description,
                        price: item.price,
                        cost: item.cost,
                        category: item.category,
                        status: item.status,
                        stock: item.stock || 0,
                        isFeatured: item.isFeatured,
                        profitMargin: item.profitMargin
                    };
                    
                    const response = await this.apiRequest('POST', '/products', apiProduct);
                    
                    if (response.success && response.data) {
                        item.apiId = response.data._id;
                        this.apiProductMap.set(item.id, response.data._id);
                        syncedCount++;
                    } else {
                        failedCount++;
                    }
                } catch (error) {
                    failedCount++;
                }
            }
            
            if (syncedCount > 0) {
                this.saveMenuItems();
                this.renderMenuGrid();
                this.showNotification(`Sync complete: ${syncedCount} items synced, ${failedCount} failed`, 'success');
            } else if (failedCount > 0) {
                this.showNotification('Sync failed for all items. Check connection.', 'error');
            } else {
                this.showNotification('All items already synced!', 'info');
            }
            
        } catch (error) {
            console.error('Bulk sync failed:', error);
            this.showNotification('Bulk sync failed. Please try again.', 'error');
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.menuManager = new MenuManager();
});

function showAddDishModal() {
    if (window.menuManager) window.menuManager.showAddDishModal();
}

function closeAddModal() {
    if (window.menuManager) window.menuManager.closeAddModal();
}

function showPerformanceModal() {
    if (window.menuManager) window.menuManager.showPerformanceModal();
}

function closePerformanceModal() {
    if (window.menuManager) window.menuManager.closePerformanceModal();
}

function filterMenu() {
    if (window.menuManager) window.menuManager.filterMenu();
}

function sortMenu() {
    if (window.menuManager) window.menuManager.sortMenu();
}

function searchMenu(query) {
    if (window.menuManager) window.menuManager.searchMenu(query);
}

function clearSearch() {
    if (window.menuManager) window.menuManager.clearSearch();
}

function exportMenu() {
    if (window.menuManager) window.menuManager.exportMenu();
}

function switchPerformanceTab(tabName) {
    if (window.menuManager) window.menuManager.switchPerformanceTab(tabName);
}

function handleLogout() {
    if (confirm('Are you sure you want to logout?')) {
        localStorage.clear();
        window.location.href = '/login';
    }
}

function changePage(direction) {
    if (window.menuManager) window.menuManager.changePage(direction);
}

function confirmDelete() {
    if (window.menuManager) window.menuManager.confirmDelete();
}

function closeDeleteModal() {
    if (window.menuManager) window.menuManager.closeDeleteModal();
}

function calculateProfit() {
    if (window.menuManager) window.menuManager.calculateProfit();
}

function bulkSync() {
    if (window.menuManager) window.menuManager.bulkSync();
}

async function processOrder(orderData) {
    try {
        const apiOrderData = {
            orderNumber: `ORD-${Date.now()}`,
            items: orderData.items.map(item => ({
                productId: item.apiId || null,
                name: item.name,
                quantity: item.quantity,
                price: item.price,
                total: item.price * item.quantity
            })),
            customerName: orderData.customerName || 'Walk-in Customer',
            customerPhone: orderData.customerPhone || '',
            totalAmount: orderData.totalAmount,
            paymentMethod: orderData.paymentMethod || 'cash',
            status: 'completed',
            notes: orderData.notes || ''
        };
        
        const response = await fetch('http://localhost:5000/api/orders', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token') || ''}`
            },
            body: JSON.stringify(apiOrderData)
        });
        
        const result = await response.json();
        
        if (response.ok && result.success) {
            const orderEvent = new CustomEvent('orderStatusUpdate', {
                detail: orderData
            });
            document.dispatchEvent(orderEvent);
            
            return { success: true, orderId: result.data._id };
        } else {
            throw new Error(result.message || 'Order processing failed');
        }
        
    } catch (error) {
        console.error('Order processing error:', error);
        return { success: false, error: error.message };
    }
}

async function apiLogin(email, password) {
    try {
        const response = await fetch('http://localhost:5000/api/auth/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ email, password })
        });
        
        const result = await response.json();
        
        if (response.ok && result.success) {
            localStorage.setItem('token', result.data.token);
            localStorage.setItem('user', JSON.stringify(result.data.user));
            return { success: true, user: result.data.user };
        } else {
            throw new Error(result.message || 'Login failed');
        }
        
    } catch (error) {
        console.error('Login error:', error);
        return { success: false, error: error.message };
    }
}

async function checkApiConnection() {
    try {
        const response = await fetch('http://localhost:5000/api/health', {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token') || ''}`
            }
        });
        
        return response.ok;
    } catch (error) {
        return false;
    }
}

async function loadApiProducts() {
    try {
        const response = await fetch('http://localhost:5000/api/products', {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token') || ''}`
            }
        });
        
        if (response.ok) {
            const result = await response.json();
            if (result.success && result.data) {
                return result.data;
            }
        }
        return [];
    } catch (error) {
        console.error('Failed to load API products:', error);
        return [];
    }
}

window.addEventListener('load', async () => {
    const isConnected = await checkApiConnection();
    if (isConnected && window.menuManager) {
        window.menuManager.syncWithAPI();
    }
});