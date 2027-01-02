document.addEventListener('DOMContentLoaded', () => {
    // Check Auth
    if (!window.requireAuth(['admin', 'super-admin'], 'sales_campaigns')) return;

    const token = localStorage.getItem('token');
    const user = window.getCurrentUser();

    // Sidebar and Profile Name are automatically handled by components.js

    // Elements
    const addCampaignBtn = document.getElementById('addCampaignBtn');
    const refreshDataBtn = document.getElementById('refreshDataBtn');
    const syncMetaCampaignsBtn = document.getElementById('syncMetaCampaignsBtn');
    const globalModal = document.getElementById('globalModal');
    const campaignTableBody = document.getElementById('campaignTableBody');
    let campaignsList = [];
    let metaCampaignsList = [];
    let visibleCampaigns = [];
    const selectedCampaignIds = new Set();
    const fltMonth = document.getElementById('fltCampaignMonth');
    const fltYear = document.getElementById('fltCampaignYear');
    const clearFiltersBtn = document.getElementById('clearCampaignFiltersBtn');
    const globalSearch = document.getElementById('globalSearch');
    const selectAllChk = document.getElementById('selectAllCampaignsChk');

    const updateSelectedButtons = () => {
        const cnt = selectedCampaignIds.size;
        const bXl = document.getElementById('btnExportSelectedXlsx');
        const bCsv = document.getElementById('btnExportSelectedCsv');
        if (bXl) bXl.title = cnt > 0 ? `Export ${cnt} Selected Campaigns (Excel)` : 'Export All Visible Campaigns (Excel)';
        if (bCsv) bCsv.title = cnt > 0 ? `Export ${cnt} Selected Campaigns (CSV)` : 'Export All Visible Campaigns (CSV)';
    };

    selectAllChk?.addEventListener('change', (e) => {
        const checked = e.target.checked;
        document.querySelectorAll('.camp-row-chk').forEach(chk => {
            chk.checked = checked;
            const cid = Number(chk.value);
            if (checked) selectedCampaignIds.add(cid);
            else selectedCampaignIds.delete(cid);
        });
        updateSelectedButtons();
    });

    window.toggleCampaignSelect = (id, checked) => {
        if (checked) selectedCampaignIds.add(id);
        else selectedCampaignIds.delete(id);
        updateSelectedButtons();
    };

    if (fltYear) {
        const curY = new Date().getFullYear();
        fltYear.innerHTML = '<option value="">All Years</option>';
        for (let y = curY + 1; y >= curY - 3; y--) {
            fltYear.innerHTML += `<option value="${y}">${y}</option>`;
        }
    }

    const applyCampaignFilters = () => {
        const m = fltMonth?.value || '';
        const y = fltYear?.value || '';
        const q = (globalSearch?.value || '').trim().toLowerCase();
        const filtered = campaignsList.filter(c => {
            if (q) {
                const hay = `${c.campaign_id || ''} ${c.meta_campaign_name || ''} ${c.tag_line || ''} ${c.product_name || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            if (m || y) {
                const dateSrc = c.meta_created_time || c.created_at;
                const dt = dateSrc ? new Date(dateSrc) : null;
                if (!dt || isNaN(dt.getTime())) return false;
                if (m && (dt.getMonth() + 1) !== Number(m)) return false;
                if (y && dt.getFullYear() !== Number(y)) return false;
            }
            return true;
        });
        renderTable(filtered);
    };

    fltMonth?.addEventListener('change', applyCampaignFilters);
    fltYear?.addEventListener('change', applyCampaignFilters);
    globalSearch?.addEventListener('input', applyCampaignFilters);
    clearFiltersBtn?.addEventListener('click', () => {
        if (fltMonth) fltMonth.value = '';
        if (fltYear) fltYear.value = '';
        if (globalSearch) globalSearch.value = '';
        renderTable(campaignsList);
    });

    // Load Data
    loadCampaigns();

    // Event Listeners
    if (addCampaignBtn) {
        addCampaignBtn.addEventListener('click', () => openCampaignModal());
    }
    if (refreshDataBtn) {
        refreshDataBtn.addEventListener('click', loadCampaigns);
    }
    if (syncMetaCampaignsBtn) {
        syncMetaCampaignsBtn.addEventListener('click', syncCampaignsFromMeta);
    }

    async function fetchMetaCampaignOptions(force = false) {
        if (!force && metaCampaignsList.length > 0) return metaCampaignsList;
        try {
            const res = await fetch(`${window.API_URL}/campaigns/meta-campaigns`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (res.ok && data.success && Array.isArray(data.campaigns)) {
                metaCampaignsList = data.campaigns;
            }
        } catch (err) {
            console.error('Error fetching Meta campaigns list:', err);
        }
        return metaCampaignsList;
    }

    async function syncCampaignsFromMeta() {
        if (!syncMetaCampaignsBtn) return;
        const origHtml = syncMetaCampaignsBtn.innerHTML;
        syncMetaCampaignsBtn.disabled = true;
        syncMetaCampaignsBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Syncing Meta...';
        try {
            const res = await fetch(`${window.API_URL}/campaigns/sync-meta`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (res.ok && data.success) {
                metaCampaignsList = [];
                await loadCampaigns();
                if (typeof window.showAlert === 'function') {
                    window.showAlert('Meta Sync Complete', data.message || 'Campaigns synced from Meta!', 'success');
                } else {
                    alert(data.message || 'Campaigns synced from Meta!');
                }
            } else {
                const msg = data.error || 'Failed to sync Meta campaigns';
                if (typeof window.showAlert === 'function') window.showAlert('Error', msg, 'error');
                else alert(msg);
            }
        } catch (err) {
            console.error(err);
            if (typeof window.showAlert === 'function') window.showAlert('Error', 'Server connection error', 'error');
            else alert('Server connection error');
        } finally {
            syncMetaCampaignsBtn.disabled = false;
            syncMetaCampaignsBtn.innerHTML = origHtml;
        }
    }

    // Close Modal on outside click
    window.addEventListener('click', (e) => {
        if (e.target === globalModal) {
            closeModal();
        }
    });

    async function loadCampaigns() {
        try {
            const res = await fetch(`${window.API_URL}/campaigns`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) throw new Error('Failed to fetch campaigns');

            const data = await res.json();
            campaignsList = data;
            applyCampaignFilters();
        } catch (error) {
            console.error('Error:', error);
            campaignTableBody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: red;">Error loading campaigns</td></tr>`;
        }
    }

    function renderTable(campaigns) {
        visibleCampaigns = campaigns || [];
        updateSelectedButtons();
        if (selectAllChk) selectAllChk.checked = false;
        if (!campaigns || campaigns.length === 0) {
            campaignTableBody.innerHTML = `<tr><td colspan="11" style="text-align: center; color: #64748b;">No campaigns found.</td></tr>`;
            return;
        }

        const fmtCampDate = (val) => {
            if (!val) return '-';
            const d = new Date(val);
            if (isNaN(d.getTime())) return '-';
            return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        };

        const renderMetaStatusBadge = (metaStatus) => {
            const ms = String(metaStatus || '').trim().toUpperCase();
            if (!ms) return `<span style="color:#94a3b8; font-size:0.68rem; font-weight:600;">Not Linked</span>`;
            const isOn = ms === 'ACTIVE';
            const bg = isOn ? '#dcfce7' : '#fee2e2';
            const color = isOn ? '#166534' : '#991b1b';
            const shortLabel = isOn ? 'ON' : (ms === 'PAUSED' || ms === 'CAMPAIGN_PAUSED' ? 'OFF' : ms.replace(/_/g, ' '));
            return `<span class="badge" title="${ms}" style="background:${bg}; color:${color};">${shortLabel}</span>`;
        };

        campaignTableBody.innerHTML = campaigns.map(c => {
            const createdTxt = fmtCampDate(c.meta_created_time || c.created_at);
            const endedTxt = c.meta_stop_time
                ? fmtCampDate(c.meta_stop_time)
                : (String(c.meta_status || '').toUpperCase() === 'ACTIVE' ? '<span style="color:#059669; font-weight:600;">Ongoing</span>' : '-');
            return `
            <tr>
                <td style="text-align:center;">
                    <input type="checkbox" class="camp-row-chk" value="${c.id}" aria-label="Select campaign ${c.campaign_id}" ${selectedCampaignIds.has(c.id) ? 'checked' : ''} onchange="window.toggleCampaignSelect(${c.id}, this.checked)" style="cursor:pointer; width:14px; height:14px;">
                </td>
                <td style="font-weight: 600; color: #1e293b; font-size:0.7rem; white-space:nowrap;">${c.campaign_id}</td>
                <td style="font-weight: 600; color: #0f172a; max-width:155px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${(c.meta_campaign_name || '-').replace(/"/g, '&quot;')}">${c.meta_campaign_name || '-'}</td>
                <td style="max-width:195px; line-height:1.25; word-break:break-word;">${c.tag_line || ''}</td>
                <td style="white-space:nowrap;"><span style="font-weight: 600; color: #059669;">${c.product_name || '-'}</span></td>
                <td style="font-weight: 600; white-space:nowrap;">₹${parseFloat(c.ad_spend || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td style="white-space:nowrap; color:#475569;">${createdTxt}</td>
                <td style="white-space:nowrap; color:#475569;">${endedTxt}</td>
                <td>
                    <span class="badge badge-${c.status}" title="${c.status === 'active' ? 'ON (ACTIVE)' : 'OFF (DEACTIVE)'}">
                        ${c.status === 'active' ? 'ON' : 'OFF'}
                    </span>
                </td>
                <td>${renderMetaStatusBadge(c.meta_status)}</td>
                <td class="action-btns" style="white-space:nowrap;">
                    <button onclick="window.exportCampaignLeads(${c.id}, 'xlsx')" title="Export Leads (Excel)" style="color:#10b981;"><i class="fas fa-file-excel"></i></button>
                    <button onclick="window.exportCampaignLeads(${c.id}, 'csv')" title="Export Leads (CSV)" style="color:#0284c7;"><i class="fas fa-file-csv"></i></button>
                    <button onclick="window.editCampaign(${c.id})" title="Edit"><i class="fas fa-edit"></i></button>
                    <button onclick="window.toggleCampaignStatus(${c.id})" title="${c.status === 'active' ? 'Deactivate' : 'Activate'}">
                        <i class="fas ${c.status === 'active' ? 'fa-ban' : 'fa-check'}"></i>
                    </button>
                    <button onclick="window.goToCampaignAnalytics(${c.id})" title="Analytics" style="color:#3b82f6;"><i class="fas fa-chart-pie"></i></button>
                    <button onclick="window.deleteCampaign(${c.id})" title="Delete" style="color:#ef4444;"><i class="fas fa-trash-alt"></i></button>
                </td>
            </tr>
        `;
        }).join('');
    }

    function openCampaignModal(campaign = null) {
        const isEdit = !!campaign;
        const title = isEdit ? 'Edit Campaign' : 'Create a Campaign';

        const html = `
            <div class="modal-content premium-card" style="max-width: 800px; width: 100%; padding: 2rem; max-height: 90vh; overflow-y: auto;">
                <div class="modal-header" style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 1.5rem;">
                    <h2 style="font-size:1.5rem; font-weight:800; color:#1e293b; margin:0;">${title}</h2>
                    <span class="close-btn" onclick="window.closeModal()" style="cursor:pointer; font-size:1.5rem; color:#64748b;">&times;</span>
                </div>
                <div class="modal-body">
                    <form id="campaignForm">
                        <input type="hidden" id="c_id" value="${isEdit ? campaign.id : ''}">
                        <input type="hidden" id="c_meta_campaign_id" value="${isEdit ? (campaign.meta_campaign_id || '') : ''}">
                        <div class="form-group" style="margin-bottom: 1rem; padding: 0.85rem; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 0.65rem;">
                            <label for="c_meta_picker" style="display:block; margin-bottom:0.4rem; font-weight:700; font-size:0.82rem; color:#1e40af;">
                                <i class="fab fa-meta"></i> Pick / Link Meta Campaign (Auto-fills ID, Spend, Product, Status & Syncs Chatbot Flow)
                            </label>
                            <select id="c_meta_picker" class="form-control-premium" style="width:100%; padding:0.65rem; border:1px solid #93c5fd; border-radius:0.5rem; background:#fff; font-size:0.85rem;">
                                <option value="">Loading Meta campaigns...</option>
                            </select>
                        </div>
                        <div class="form-group" style="margin-bottom: 1rem;">
                            <label for="c_campaign_id" style="display:block; margin-bottom:0.5rem; font-weight:600; font-size:0.875rem;">Campaign ID (Meta Campaign ID)</label>
                            <input type="text" id="c_campaign_id" class="form-control-premium" value="${isEdit ? campaign.campaign_id : ''}" required style="width:100%; padding:0.75rem; border:1px solid #cbd5e1; border-radius:0.5rem;">
                        </div>
                        <div class="form-group" style="margin-bottom: 1rem;">
                            <label for="c_tag_line" style="display:block; margin-bottom:0.5rem; font-weight:600; font-size:0.875rem;">Tag Line / Text</label>
                            <textarea id="c_tag_line" class="form-control-premium" required style="width:100%; padding:0.75rem; border:1px solid #cbd5e1; border-radius:0.5rem; min-height:80px;">${isEdit ? campaign.tag_line : ''}</textarea>
                        </div>
                        <div class="form-group" style="margin-bottom: 1rem;">
                            <label for="c_product_name" style="display:block; margin-bottom:0.5rem; font-weight:600; font-size:0.875rem;">Product Name</label>
                            <input type="text" id="c_product_name" class="form-control-premium" value="${isEdit ? (campaign.product_name || '') : ''}" placeholder="e.g. Trolley, Dumper, Brush Cutter" style="width:100%; padding:0.75rem; border:1px solid #cbd5e1; border-radius:0.5rem;">
                        </div>
                        <div class="form-group" style="margin-bottom: 1rem;">
                            <label for="c_ad_spend" style="display:block; margin-bottom:0.5rem; font-weight:600; font-size:0.875rem;">Ad Spend Amount (₹)</label>
                            <input type="number" step="0.01" id="c_ad_spend" class="form-control-premium" value="${isEdit ? (campaign.ad_spend || 0) : ''}" style="width:100%; padding:0.75rem; border:1px solid #cbd5e1; border-radius:0.5rem;">
                        </div>
                        <div class="form-group" style="margin-bottom: 1rem;">
                            <label for="c_status" style="display:block; margin-bottom:0.5rem; font-weight:600; font-size:0.875rem;">Status</label>
                            <select id="c_status" class="form-control-premium" style="width:100%; padding:0.75rem; border:1px solid #cbd5e1; border-radius:0.5rem;">
                                <option value="active" ${(!isEdit || campaign.status === 'active') ? 'selected' : ''}>Active</option>
                                <option value="deactive" ${(isEdit && campaign.status === 'deactive') ? 'selected' : ''}>Deactive</option>
                            </select>
                        </div>
                        
                        <div class="form-group" style="margin-bottom: 1rem; border-top: 1px solid #e2e8f0; padding-top: 1rem;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
                                <span style="font-weight:600; font-size:0.875rem; color:#1e293b;">Auto Replies Sequence</span>
                                <button type="button" class="btn btn-outline" onclick="window.addAutoReplyBlock()" style="padding: 0.25rem 0.5rem; font-size: 0.75rem;"><i class="fas fa-plus"></i> Add Reply</button>
                            </div>
                            <div id="autoRepliesContainer" style="display: flex; flex-direction: column; gap: 0.75rem;">
                                <!-- Blocks injected here -->
                            </div>
                        </div>
                        
                        <div style="display:flex; justify-content:flex-end; gap:1rem; margin-top:2rem;">
                            <button type="button" class="btn btn-outline" onclick="window.closeModal()" style="padding:0.75rem 1.5rem; border-radius:0.5rem; border:none; background:#f1f5f9; color:#64748b; font-weight:600; cursor:pointer;">Cancel</button>
                            <button type="submit" class="btn" style="padding:0.75rem 1.5rem; border-radius:0.5rem; border:none; background:var(--primary-color); color:white; font-weight:600; cursor:pointer;">Save</button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        globalModal.innerHTML = html;
        globalModal.classList.add('show');

        fetchMetaCampaignOptions().then(list => {
            const picker = document.getElementById('c_meta_picker');
            if (!picker) return;
            if (!list.length) {
                picker.innerHTML = '<option value="">-- No Meta campaigns found (enter manually) --</option>';
                return;
            }
            const currentMetaId = isEdit ? (campaign.meta_campaign_id || campaign.campaign_id || '') : '';
            picker.innerHTML = '<option value="">-- Select Meta Campaign to auto-fill / replace ID --</option>' +
                list.map(m => `<option value="${m.meta_id}" ${m.meta_id === currentMetaId ? 'selected' : ''}>${m.name} (${m.meta_id}) • ${m.effective_status} • ₹${Number(m.ad_spend || 0).toLocaleString('en-IN')}</option>`).join('');

            picker.addEventListener('change', () => {
                const m = list.find(x => x.meta_id === picker.value);
                if (!m) return;
                document.getElementById('c_campaign_id').value = m.meta_id;
                document.getElementById('c_meta_campaign_id').value = m.meta_id;
                document.getElementById('c_ad_spend').value = m.ad_spend || 0;
                const statusEl = document.getElementById('c_status');
                if (statusEl) statusEl.value = m.crm_status || 'active';
                const prodEl = document.getElementById('c_product_name');
                if (prodEl && (!prodEl.value.trim() || !isEdit) && m.product_name) {
                    prodEl.value = m.product_name;
                }
                const tagEl = document.getElementById('c_tag_line');
                if (tagEl && !tagEl.value.trim()) {
                    tagEl.value = m.tag_line || m.name;
                }
            });
        });

        document.getElementById('campaignForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            await saveCampaign(isEdit);
        });
    }

    window.closeModal = function () {
        globalModal.classList.remove('show');
    };

    window.editCampaign = async function (id) {
        const camp = campaignsList.find(c => c.id === id);
        if (!camp) return;

        // Fetch full campaign details to get auto_replies
        let autoReplies = [];
        try {
            const res = await fetch(`${window.API_URL}/campaigns`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const data = await res.json();
                const fullCamp = data.find(c => c.id === id);
                if (fullCamp && fullCamp.auto_replies) {
                    autoReplies = typeof fullCamp.auto_replies === 'string' ? JSON.parse(fullCamp.auto_replies) : fullCamp.auto_replies;
                }
            }
        } catch (e) { console.error('Failed to fetch full campaign details for edit'); }

        openCampaignModal({ ...camp, auto_replies: autoReplies });
        renderAutoReplies(autoReplies);
    };

    window.currentAutoReplies = [];

    function renderAutoReplies(replies) {
        window.currentAutoReplies = replies || [];
        drawAutoReplies();
    }

    window.addAutoReplyBlock = function () {
        window.currentAutoReplies.push({ type: 'text', content: '' });
        drawAutoReplies();
    };

    window.removeAutoReply = function (index) {
        window.currentAutoReplies.splice(index, 1);
        drawAutoReplies();
    };

    window.moveAutoReply = function (index, dir) {
        if (dir === -1 && index > 0) {
            const temp = window.currentAutoReplies[index];
            window.currentAutoReplies[index] = window.currentAutoReplies[index - 1];
            window.currentAutoReplies[index - 1] = temp;
        } else if (dir === 1 && index < window.currentAutoReplies.length - 1) {
            const temp = window.currentAutoReplies[index];
            window.currentAutoReplies[index] = window.currentAutoReplies[index + 1];
            window.currentAutoReplies[index + 1] = temp;
        }
        drawAutoReplies();
    };

    window.updateReplyType = function (index, type) {
        window.currentAutoReplies[index].type = type;
        drawAutoReplies();
    }

    function drawAutoReplies() {
        const container = document.getElementById('autoRepliesContainer');
        if (!container) return;

        container.innerHTML = window.currentAutoReplies.map((reply, index) => {
            let inputHtml = '';
            if (reply.type === 'text') {
                inputHtml = `<textarea placeholder="Enter message text" oninput="window.currentAutoReplies[${index}].content = this.value" class="form-control-premium" style="width:100%; padding:0.75rem; border-radius:0.5rem; font-size:0.875rem; min-height:80px; resize:vertical; font-family:inherit; border:1px solid #cbd5e1; outline:none;">${reply.content || ''}</textarea>`;
            } else {
                // Media type
                inputHtml = `
                    <div style="display:flex; flex-direction: column; gap:0.75rem; background:#fff; padding:1rem; border-radius:0.5rem; border:1px dashed #cbd5e1;">
                        <input type="file" accept="${reply.type === 'image' ? 'image/*' : 'video/*'}" onchange="window.handleAutoReplyFile(event, ${index})" style="font-size:0.875rem;">
                        ${reply.url ? `<a href="${reply.url}" target="_blank" style="font-size:0.875rem; color:var(--primary-color); font-weight:500; text-decoration:none;"><i class="fas fa-external-link-alt"></i> View Current Media</a>` : ''}
                        ${reply.mediaData ? `<span style="font-size:0.875rem; color:#10b981; font-weight:500;"><i class="fas fa-check-circle"></i> New file selected</span>` : ''}
                        <input type="text" placeholder="Caption (optional)" oninput="window.currentAutoReplies[${index}].caption = this.value" value="${reply.caption || ''}" class="form-control-premium" style="width:100%; padding:0.75rem; border-radius:0.5rem; font-size:0.875rem; border:1px solid #cbd5e1; outline:none;">
                    </div>
                `;
            }

            return `
            <div style="border: 1px solid #e2e8f0; border-radius: 0.5rem; background: #f8fafc; overflow: hidden; margin-bottom: 0.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
                <!-- Header of the reply block -->
                <div style="background: #f1f5f9; padding: 0.75rem 1rem; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center;">
                    <div style="display: flex; align-items: center; gap: 0.5rem;">
                        <span style="font-size: 0.75rem; font-weight: 700; color: #64748b; text-transform: uppercase;">Step ${index + 1}</span>
                        <select onchange="window.updateReplyType(${index}, this.value)" style="padding: 0.25rem 0.5rem; font-size: 0.875rem; border-radius: 0.25rem; border: 1px solid #cbd5e1; outline:none;">
                            <option value="text" ${reply.type === 'text' ? 'selected' : ''}>Text Message</option>
                            <option value="image" ${reply.type === 'image' ? 'selected' : ''}>Image Message</option>
                            <option value="video" ${reply.type === 'video' ? 'selected' : ''}>Video Message</option>
                        </select>
                    </div>
                    <div style="display: flex; gap: 0.25rem;">
                        <button type="button" onclick="window.confirmAutoReply(this, ${index})" style="cursor:pointer; background:#fff; border:1px solid #10b981; border-radius:0.25rem; width:28px; height:28px; color:#10b981; display:flex; align-items:center; justify-content:center; margin-left:0.5rem;" title="Confirm Reply"><i class="fas fa-check"></i></button>
                        <button type="button" onclick="window.moveAutoReply(${index}, -1)" ${index === 0 ? 'disabled' : ''} style="cursor:${index === 0 ? 'not-allowed' : 'pointer'}; background:#fff; border:1px solid #e2e8f0; border-radius:0.25rem; width:28px; height:28px; color:${index === 0 ? '#cbd5e1' : '#64748b'}; display:flex; align-items:center; justify-content:center; margin-left:0.5rem;" title="Move Up"><i class="fas fa-arrow-up"></i></button>
                        <button type="button" onclick="window.moveAutoReply(${index}, 1)" ${index === window.currentAutoReplies.length - 1 ? 'disabled' : ''} style="cursor:${index === window.currentAutoReplies.length - 1 ? 'not-allowed' : 'pointer'}; background:#fff; border:1px solid #e2e8f0; border-radius:0.25rem; width:28px; height:28px; color:${index === window.currentAutoReplies.length - 1 ? '#cbd5e1' : '#64748b'}; display:flex; align-items:center; justify-content:center; margin-left:0.25rem;" title="Move Down"><i class="fas fa-arrow-down"></i></button>
                        <button type="button" onclick="window.removeAutoReply(${index})" style="cursor:pointer; background:#fff; border:1px solid #fee2e2; border-radius:0.25rem; width:28px; height:28px; color:#ef4444; display:flex; align-items:center; justify-content:center; margin-left:0.5rem;" title="Delete"><i class="fas fa-trash-alt"></i></button>
                    </div>
                </div>
                <!-- Body of the reply block -->
                <div style="padding: 1rem;">
                    ${inputHtml}
                </div>
            </div>
            `;
        }).join('');
    }

    window.handleAutoReplyFile = function (event, index) {
        const file = event.target.files[0];
        if (!file) return;

        const MAX_SIZE_MB = 130;
        const maxSizeBytes = MAX_SIZE_MB * 1024 * 1024;
        if (file.size > maxSizeBytes) {
            alert(`File is too large. Please upload a file smaller than ${MAX_SIZE_MB} MB.`);
            event.target.value = ''; // Reset file input
            return;
        }

        const reader = new FileReader();
        reader.onload = function (e) {
            window.currentAutoReplies[index].mediaData = e.target.result;
            window.currentAutoReplies[index].mimeType = file.type;
            drawAutoReplies();
        };
        reader.readAsDataURL(file);
    };

    window.confirmAutoReply = function (btnEl, index) {
        // Visual feedback only, as state is saved via oninput
        btnEl.style.background = '#10b981';
        btnEl.style.color = '#fff';
        btnEl.innerHTML = '<i class="fas fa-check-double"></i>';
        setTimeout(() => {
            btnEl.style.background = '#fff';
            btnEl.style.color = '#10b981';
            btnEl.innerHTML = '<i class="fas fa-check"></i>';
        }, 1500);
    };

    window.toggleCampaignStatus = async function (id) {
        const camp = campaignsList.find(c => c.id === id);
        if (!camp) return;
        const newStatus = camp.status === 'active' ? 'deactive' : 'active';
        if (confirm(`Are you sure you want to ${newStatus === 'active' ? 'activate' : 'deactivate'} this campaign?`)) {
            try {
                const res = await fetch(`${window.API_URL}/campaigns/${id}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        campaign_id: camp.campaign_id,
                        tag_line: camp.tag_line,
                        status: newStatus,
                        ad_spend: camp.ad_spend,
                        auto_replies: typeof camp.auto_replies === 'string' ? JSON.parse(camp.auto_replies) : camp.auto_replies
                    })
                });

                if (res.ok) {
                    loadCampaigns();
                    if (typeof window.showAlert === 'function') {
                        window.showAlert('Success', `Campaign successfully ${newStatus === 'active' ? 'activated' : 'deactivated'}`, 'success');
                    } else {
                        alert(`Campaign successfully ${newStatus === 'active' ? 'activated' : 'deactivated'}`);
                    }
                } else {
                    let errMsg = 'Failed to update campaign';
                    try {
                        const err = await res.json();
                        errMsg = err.error || errMsg;
                    } catch (jsonErr) {
                        errMsg = `Server error (Status: ${res.status})`;
                    }
                    if (typeof window.showAlert === 'function') {
                        window.showAlert('Error', errMsg, 'error');
                    } else {
                        alert(errMsg);
                    }
                }
            } catch (error) {
                console.error(error);
                if (typeof window.showAlert === 'function') {
                    window.showAlert('Error', 'Server connection error', 'error');
                } else {
                    alert('Server connection error');
                }
            }
        }
    };

    window.goToCampaignAnalytics = function (id) {
        window.location.href = `reports.html?tab=campaign-analytics&campaign_id=${id}`;
    };

    function getMonthYearFileTag() {
        const m = document.getElementById('fltCampaignMonth')?.value || '';
        const y = document.getElementById('fltCampaignYear')?.value || '';
        const monthNames = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        if (m && y) return `${monthNames[Number(m)] || m}_${y}`;
        if (m) return `${monthNames[Number(m)] || m}_AllYears`;
        if (y) return `${y}`;
        return 'All_Months';
    }

    function mapLeadRow(l, camp, idx) {
        return {
            '#': idx + 1,
            'Campaign Name': camp.campaign_id || '',
            'Product': l.interested_product || camp.product_name || '',
            'Lead ID': l.lead_id,
            'Lead Date': l.lead_date || '',
            'Customer Name': l.customer_name || '',
            'Phone Number': l.phone_number || '',
            'District': l.district || '',
            'State': l.state || '',
            'Taluk': l.taluk || '',
            'Village': l.village || '',
            'Pincode': l.pincode || '',
            'Status': l.status || '',
            'Source': l.source || '',
            'Assigned To': l.assigned_to_name || '',
            'First Message': l.first_message || ''
        };
    }

    function downloadCsvRows(rows, fileName) {
        const headers = Object.keys(rows[0]);
        const escCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
        const csvContent = [headers.map(escCsv).join(','), ...rows.map(r => headers.map(h => escCsv(r[h])).join(','))].join('\r\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    window.exportSelectedCampaigns = async (format = 'xlsx') => {
        const ids = selectedCampaignIds.size > 0
            ? Array.from(selectedCampaignIds)
            : visibleCampaigns.map(c => c.id);
        if (!ids.length) return alert('No campaigns available to export.');

        try {
            const m = document.getElementById('fltCampaignMonth')?.value || '';
            const y = document.getElementById('fltCampaignYear')?.value || '';
            const params = new URLSearchParams();
            if (m) params.append('month', m);
            if (y) params.append('year', y);

            const results = await Promise.all(ids.map(async (id) => {
                const res = await fetch(`${window.API_URL}/campaigns/${id}/leads?${params.toString()}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await res.json();
                if (!res.ok || !data.success) throw new Error(data.message || `Failed for campaign ${id}`);
                return data;
            }));

            const periodTag = getMonthYearFileTag();
            const prefix = selectedCampaignIds.size > 0 ? 'Selected_Campaigns_Leads' : 'All_Campaigns_Leads';
            const fileName = `${prefix}_${periodTag}.${format === 'csv' ? 'csv' : 'xlsx'}`;

            if (format === 'csv') {
                const combinedRows = [];
                results.forEach(d => {
                    const camp = d.campaign || {};
                    (d.leads || []).forEach(l => combinedRows.push(mapLeadRow(l, camp, combinedRows.length)));
                });
                if (!combinedRows.length) return alert('No leads found for the selected campaigns in this Month/Year.');
                downloadCsvRows(combinedRows, fileName);
            } else {
                const wb = XLSX.utils.book_new();
                const usedSheetNames = new Set();
                let totalLeads = 0;

                results.forEach((d, idx) => {
                    const camp = d.campaign || {};
                    const leads = d.leads || [];
                    totalLeads += leads.length;
                    const rows = leads.length
                        ? leads.map((l, i) => mapLeadRow(l, camp, i))
                        : [{ 'Campaign Name': camp.campaign_id || '', Message: 'No leads in selected period' }];

                    let sheetName = String(camp.campaign_id || camp.product_name || `Campaign_${idx + 1}`)
                        .replace(/[\[\]\*\?\/\\:]/g, '_')
                        .slice(0, 31) || `Sheet_${idx + 1}`;
                    let suffix = 1;
                    while (usedSheetNames.has(sheetName)) {
                        const tail = `_${suffix++}`;
                        sheetName = sheetName.slice(0, 31 - tail.length) + tail;
                    }
                    usedSheetNames.add(sheetName);
                    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), sheetName);
                });

                if (totalLeads === 0) return alert('No leads found for the selected campaigns in this Month/Year.');
                XLSX.writeFile(wb, fileName);
            }
        } catch (err) {
            console.error('Bulk export campaigns error:', err);
            alert(err.message || 'Failed to export selected campaigns');
        }
    };

    window.exportCampaignLeads = async (id, format = 'xlsx') => {
        try {
            const m = document.getElementById('fltCampaignMonth')?.value || '';
            const y = document.getElementById('fltCampaignYear')?.value || '';
            const params = new URLSearchParams();
            if (m) params.append('month', m);
            if (y) params.append('year', y);

            const res = await fetch(`${window.API_URL}/campaigns/${id}/leads?${params.toString()}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch campaign leads');

            const leads = data.leads || [];
            if (!leads.length) {
                alert('No leads found for this campaign in the selected Month/Year.');
                return;
            }

            const camp = data.campaign || {};
            const baseLabel = (camp.campaign_id || camp.product_name || `Campaign_${id}`).replace(/[^a-zA-Z0-9_-]+/g, '_');
            const periodTag = getMonthYearFileTag();
            const fileName = `${baseLabel}_Leads_${periodTag}.${format === 'csv' ? 'csv' : 'xlsx'}`;
            const rows = leads.map((l, idx) => mapLeadRow(l, camp, idx));

            if (format === 'csv') {
                downloadCsvRows(rows, fileName);
            } else {
                const wb = XLSX.utils.book_new();
                const sheetName = String(camp.campaign_id || camp.product_name || 'Campaign_Leads')
                    .replace(/[\[\]\*\?\/\\:]/g, '_')
                    .slice(0, 31) || 'Campaign_Leads';
                XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), sheetName);
                XLSX.writeFile(wb, fileName);
            }
        } catch (err) {
            console.error('Export campaign leads error:', err);
            alert(err.message || 'Failed to export campaign leads');
        }
    };

    window.deleteCampaign = async function (id) {
        const camp = campaignsList.find(c => c.id === id);
        if (!camp) return;
        if (confirm(`Are you sure you want to delete campaign "${camp.campaign_id}"?`)) {
            try {
                const res = await fetch(`${window.API_URL}/campaigns/${id}`, {
                    method: 'DELETE',
                    headers: {
                        'Authorization': `Bearer ${token}`
                    }
                });

                if (res.ok) {
                    loadCampaigns();
                    if (typeof window.showAlert === 'function') {
                        window.showAlert('Success', 'Campaign deleted successfully', 'success');
                    } else {
                        alert('Campaign deleted successfully');
                    }
                } else {
                    let errMsg = 'Failed to delete campaign';
                    try {
                        const err = await res.json();
                        errMsg = err.error || errMsg;
                    } catch (jsonErr) {
                        errMsg = `Server error (Status: ${res.status})`;
                    }
                    if (typeof window.showAlert === 'function') {
                        window.showAlert('Error', errMsg, 'error');
                    } else {
                        alert(errMsg);
                    }
                }
            } catch (error) {
                console.error(error);
                if (typeof window.showAlert === 'function') {
                    window.showAlert('Error', 'Server connection error', 'error');
                } else {
                    alert('Server connection error');
                }
            }
        }
    };

    async function saveCampaign(isEdit) {
        const id = document.getElementById('c_id').value;
        const campaign_id = document.getElementById('c_campaign_id').value.trim();
        const meta_campaign_id = (document.getElementById('c_meta_campaign_id')?.value || '').trim() || null;
        const tag_line = document.getElementById('c_tag_line').value;
        const product_name = document.getElementById('c_product_name').value.trim();
        const ad_spend = parseFloat(document.getElementById('c_ad_spend').value) || 0;
        const status = document.getElementById('c_status')?.value || 'active';

        const payload = { campaign_id, meta_campaign_id, tag_line, product_name, ad_spend, status, auto_replies: window.currentAutoReplies };
        const url = isEdit ? `${window.API_URL}/campaigns/${id}` : `${window.API_URL}/campaigns`;
        const method = isEdit ? 'PUT' : 'POST';

        try {
            const res = await fetch(url, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                const resData = await res.json().catch(() => ({}));
                closeModal();
                loadCampaigns();
                const syncNote = resData.chatbot_nodes_synced > 0 ? ` (${resData.chatbot_nodes_synced} Chatbot Flow(s) synced!)` : '';
                if (typeof window.showAlert === 'function') {
                    window.showAlert('Success', (isEdit ? 'Campaign updated successfully!' : 'Campaign created successfully!') + syncNote, 'success');
                } else {
                    alert((isEdit ? 'Campaign updated successfully!' : 'Campaign created successfully!') + syncNote);
                }
            } else {
                let errMsg = 'Failed to save campaign';
                try {
                    const err = await res.json();
                    errMsg = err.error || errMsg;
                } catch (jsonErr) {
                    errMsg = `Server error (Status: ${res.status})`;
                }
                if (typeof window.showAlert === 'function') {
                    window.showAlert('Error', errMsg, 'error');
                } else {
                    alert(errMsg);
                }
            }
        } catch (error) {
            console.error(error);
            if (typeof window.showAlert === 'function') {
                window.showAlert('Error', 'Server connection error', 'error');
            } else {
                alert('Server connection error');
            }
        }
    }
});
