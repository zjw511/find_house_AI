(function () {
  var DEBUG = true;
  var editingId = null;

  var ROOM_TYPES = ['一室零厅', '一室一厅', '二室一厅', '二室二厅', '三室一厅', '三室二厅', '四室及以上'];
  var FACILITIES = ['空调', '洗衣机', '冰箱', '热水器', '暖气', 'WiFi', '衣柜', '床', '沙发', '电视', '燃气灶', '油烟机'];
  var DECORATIONS = ['精装修', '简装', '毛坯', '豪华装修', '新装修'];
  var SURROUNDING = ['超市', '医院', '学校', '公园', '健身房', '餐饮'];
  var TRANSPORTS = ['地铁站', '公交站', '主干道', '高速入口', '共享单车', '打车便利'];
  var WEIGHT_ITEMS = [
    { key: 'transportation', label: '交通便利性', icon: '🚗', def: 30 },
    { key: 'decoration', label: '装修风格', icon: '🎨', def: 20 },
    { key: 'facilities', label: '周边设施', icon: '🏪', def: 25 },
    { key: 'orientation', label: '朝向', icon: '☀️', def: 10 },
    { key: 'quiet', label: '安静程度', icon: '🔇', def: 10 },
    { key: 'floor', label: '楼层偏好', icon: '🏢', def: 5 }
  ];

  var AI_CONFIG = {
    url: '/api/ai',
    apiKey: '',
    model: 'LongCat-Flash-Lite',
    maxTokens: 1500,
    temperature: 0.7,
    corsProxies: [
      'https://api.codetabs.com/v1/proxy?quest=',
      'https://cors.eu.org/',
      'https://api.allorigins.win/raw?url=',
      'https://corsproxy.io/?'
    ]
  };

  function $(id) { return document.getElementById(id); }

  function log() {
    if (!DEBUG) return;
    var args = Array.prototype.slice.call(arguments);
    args.unshift('[DEBUG]');
    console.log.apply(console, args);
  }

  function escapeHtml(str) {
    var div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
  }

  function showToast(msg, type) {
    type = type || 'info';
    var icons = { success: '✅', error: '❌', info: 'ℹ️' };
    var toast = document.createElement('div');
    toast.className = 'toast toast-' + type;
    toast.innerHTML = '<span>' + (icons[type] || 'ℹ️') + '</span> ' + escapeHtml(msg);
    $('toastContainer').appendChild(toast);
    setTimeout(function () {
      toast.classList.add('toast-removing');
      toast.addEventListener('animationend', function () { toast.remove(); });
    }, 2500);
  }

  function callAI(systemPrompt, userMessage, onSuccess, onError) {
    log('callAI 发送请求', { model: AI_CONFIG.model, systemLen: (systemPrompt || '').length, userLen: userMessage.length });

    var messages = [];
    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt });
    }
    messages.push({ role: 'user', content: userMessage });

    var headers = {
      'Content-Type': 'application/json'
    };
    if (AI_CONFIG.apiKey) {
      headers['Authorization'] = 'Bearer ' + AI_CONFIG.apiKey;
    }

    fetch(AI_CONFIG.url, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        model: AI_CONFIG.model,
        messages: messages,
        max_tokens: AI_CONFIG.maxTokens,
        temperature: AI_CONFIG.temperature
      })
    })
    .then(function (res) {
      log('callAI 响应状态', res.status);
      if (!res.ok) throw new Error('API 请求失败: ' + res.status);
      return res.json();
    })
    .then(function (data) {
      if (data.choices && data.choices[0] && data.choices[0].message) {
        var content = data.choices[0].message.content;
        log('callAI 返回内容', content.substring(0, 200) + (content.length > 200 ? '...' : ''));
        onSuccess(content);
      } else {
        log('callAI 返回格式异常', data);
        onError('AI 返回数据格式异常');
      }
    })
    .catch(function (err) {
      log('callAI 请求失败', err.message);
      onError(err.message || '网络请求失败');
    });
  }

  function getFormData() {
    var cbs = document.querySelectorAll('#facilityChecks input:checked');
    var facilities = [];
    cbs.forEach(function (cb) { facilities.push(cb.value); });
    var data = {
      name: $('name').value.trim(),
      location: $('location').value.trim(),
      roomType: $('roomType').value,
      price: parseInt($('price').value) || 0,
      area: parseInt($('area').value) || 0,
      floor: $('floor').value.trim(),
      orientation: $('orientation').value,
      facilities: facilities,
      decoration: $('decoration').value,
      contact: $('contact').value.trim(),
      webLink: $('webLink').value.trim(),
      imageUrl: $('imageUrl').value.trim(),
      remark: $('remark').value.trim()
    };
    log('getFormData', data);
    return data;
  }

  function validateForm(data) {
    if (!data.name) return '请输入房源名称';
    if (!data.location) return '请输入位置';
    if (!data.roomType) return '请选择房型';
    if (!data.price || data.price <= 0) return '请输入有效的月租金';
    return null;
  }

  function resetForm() {
    log('resetForm 重置表单');
    $('houseForm').reset();
    $('houseId').value = '';
    editingId = null;
    $('formTitle').textContent = '添加新房源';
    $('btnSubmitText').textContent = '💾 保存房源';
    $('btnCancel').style.display = 'none';
    $('remarkCount').textContent = '0/300';
    $('imagePreview').style.display = 'none';
    $('imagePreviewImg').src = '';
  }

  function fillFormForEdit(prop) {
    log('fillFormForEdit 编辑房源', { id: prop.id, name: prop.name });
    $('name').value = prop.name;
    $('location').value = prop.location;
    $('roomType').value = prop.roomType;
    $('price').value = prop.price;
    $('area').value = prop.area || '';
    $('floor').value = prop.floor || '';
    $('orientation').value = prop.orientation || '';
    $('decoration').value = prop.decoration || '';
    $('contact').value = prop.contact || '';
    $('webLink').value = prop.webLink || '';
    $('imageUrl').value = prop.imageUrl || '';
    if (prop.imageUrl) {
      $('imagePreviewImg').src = prop.imageUrl;
      $('imagePreview').style.display = '';
    } else {
      $('imagePreview').style.display = 'none';
    }
    $('remark').value = prop.remark || '';
    $('remarkCount').textContent = (prop.remark || '').length + '/300';
    var cbs = document.querySelectorAll('#facilityChecks input');
    cbs.forEach(function (cb) {
      cb.checked = (prop.facilities || []).indexOf(cb.value) !== -1;
    });
    $('formTitle').textContent = '编辑房源';
    $('btnSubmitText').textContent = '💾 更新房源';
    $('btnCancel').style.display = '';
    editingId = prop.id;
  }

  function renderPropertyList() {
    var list = HouseStorage.getProperties();
    log('renderPropertyList 渲染列表', { count: list.length });
    var el = $('houseList');
    $('houseCount').textContent = list.length;
    $('savedCount').textContent = '共 ' + list.length + ' 套';

    if (list.length === 0) {
      el.innerHTML = '<div class="empty-state"><span class="empty-icon">📋</span><p>暂无房源信息</p><p class="empty-hint">在上方表单中填写并保存你的第一个房源吧</p></div>';
      updateReportBtn();
      return;
    }

    var html = '';
    list.forEach(function (prop) {
      var initial = prop.name.charAt(0);
      html += '<div class="property-card">';
      if (prop.imageUrl) {
        html += '<div class="property-card-image"><img src="' + escapeHtml(prop.imageUrl) + '" alt="" onerror="this.parentElement.style.display=\'none\'"></div>';
      } else {
        html += '<div class="property-card-avatar">' + escapeHtml(initial) + '</div>';
      }
      html += '<div class="property-card-body">';
      html += '<div class="property-card-header">';
      html += '<span class="property-card-name">' + escapeHtml(prop.name) + '</span>';
      html += '<span class="property-card-type">' + escapeHtml(prop.roomType) + '</span>';
      html += '</div>';
      html += '<div class="property-card-info">';
      html += '<span>📍 ' + escapeHtml(prop.location) + '</span>';
      html += '<span class="property-card-price">💰 ' + prop.price + ' 元/月</span>';
      if (prop.area) html += '<span>📐 ' + prop.area + ' ㎡</span>';
      if (prop.floor) html += '<span>🏢 ' + escapeHtml(prop.floor) + '</span>';
      html += '</div>';
      html += '<div class="property-card-detail">';
      if (prop.orientation) html += '朝向: ' + escapeHtml(prop.orientation) + ' · ';
      if (prop.decoration) html += '装修: ' + escapeHtml(prop.decoration) + ' · ';
      if (prop.contact) html += '联系: ' + escapeHtml(prop.contact);
      html += '</div>';
      if (prop.remark) {
        html += '<div class="property-card-detail">📝 ' + escapeHtml(prop.remark) + '</div>';
      }
      if (prop.webLink) {
        html += '<a class="property-card-link" href="' + escapeHtml(prop.webLink) + '" target="_blank" rel="noopener">🔗 打开详情页</a>';
      }
      html += '</div>';
      html += '<div class="property-card-actions">';
      html += '<button class="btn btn-text" data-ai="' + prop.id + '" title="AI分析">🤖</button>';
      html += '<button class="btn btn-text" data-edit="' + prop.id + '">✏️</button>';
      html += '<button class="btn btn-text" style="color:var(--color-danger);" data-delete="' + prop.id + '">🗑</button>';
      html += '</div>';
      html += '</div>';
    });

    el.innerHTML = html;

    el.querySelectorAll('[data-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = parseInt(this.dataset.edit);
        var prop = HouseStorage.getProperties().find(function (p) { return p.id === id; });
        if (prop) {
          fillFormForEdit(prop);
          el.closest('.panel-body').scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    });

    el.querySelectorAll('[data-delete]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = parseInt(this.dataset.delete);
        var prop = HouseStorage.getProperties().find(function (p) { return p.id === id; });
        if (!prop) return;
        if (confirm('确定删除房源「' + prop.name + '」吗？')) {
          HouseStorage.deleteProperty(id);
          if (editingId === id) resetForm();
          renderPropertyList();
          showToast('房源已删除', 'info');
        }
      });
    });

    el.querySelectorAll('[data-ai]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        callPropAI(parseInt(this.dataset.ai));
      });
    });

    updateReportBtn();
  }

  function updateReportBtn() {
    var list = HouseStorage.getProperties();
    var btn = $('btnGenReport');
    var hint = $('reportHint');
    if (list.length > 0) {
      btn.disabled = false;
      hint.textContent = '已录入 ' + list.length + ' 套房源，点击生成AI对比报告';
    } else {
      btn.disabled = true;
      hint.textContent = '请先添加至少一个房源后再生成报告';
    }
  }

  function callPropAI(propId) {
    log('callPropAI 单套AI分析', { propId: propId });
    var prop = HouseStorage.getProperties().find(function (p) { return p.id === propId; });
    if (!prop) { log('callPropAI 房源不存在', propId); return; }

    var cond = collectConditions();
    var propInfo = '房源名称：' + prop.name + '\n';
    propInfo += '位置：' + prop.location + '\n';
    propInfo += '房型：' + prop.roomType + '\n';
    propInfo += '月租金：' + prop.price + '元\n';
    if (prop.area) propInfo += '面积：' + prop.area + '㎡\n';
    if (prop.floor) propInfo += '楼层：' + prop.floor + '\n';
    if (prop.orientation) propInfo += '朝向：' + prop.orientation + '\n';
    if (prop.decoration) propInfo += '装修：' + prop.decoration + '\n';
    if (prop.facilities && prop.facilities.length > 0) propInfo += '配套设施：' + prop.facilities.join('、') + '\n';
    if (prop.contact) propInfo += '联系方式：' + prop.contact + '\n';
    if (prop.remark) propInfo += '备注：' + prop.remark + '\n';
    if (prop.webLink) propInfo += '网站链接：' + prop.webLink + '\n';

    var condInfo = '';
    if (cond.hBudgetMin || cond.hBudgetMax) condInfo += '预算范围：' + (cond.hBudgetMin || '不限') + ' - ' + (cond.hBudgetMax || '不限') + '元/月\n';
    if (cond.hAreaMin || cond.hAreaMax) condInfo += '面积要求：' + (cond.hAreaMin || '不限') + ' - ' + (cond.hAreaMax || '不限') + '㎡\n';
    if (cond.hLocations && cond.hLocations.length > 0) condInfo += '期望位置：' + cond.hLocations.join('、') + '\n';
    if (cond.hRoomTypes && cond.hRoomTypes.length > 0) condInfo += '要求房型：' + cond.hRoomTypes.join('、') + '\n';
    if (cond.hFloor) condInfo += '楼层要求：' + cond.hFloor + '\n';
    if (cond.hFacilities && cond.hFacilities.length > 0) condInfo += '必要设施：' + cond.hFacilities.join('、') + '\n';
    if (cond.sDecorations && cond.sDecorations.length > 0) condInfo += '装修偏好：' + cond.sDecorations.join('、') + '\n';
    if (cond.sFacilities && cond.sFacilities.length > 0) condInfo += '周边偏好：' + cond.sFacilities.join('、') + '\n';
    if (cond.sTransports && cond.sTransports.length > 0) condInfo += '交通偏好：' + cond.sTransports.join('、') + '\n';
    if (cond.sOrientation) condInfo += '朝向偏好：' + cond.sOrientation + '\n';
    if (cond.sFloorPref) condInfo += '楼层偏好：' + cond.sFloorPref + '\n';

    showModalLoading('🤖 AI 正在分析「' + prop.name + '」...');

    var systemPrompt = '你是一个专业的租房分析助手。请根据用户提供的房源信息和偏好条件，给出简洁专业的分析评价。包含：1）该房源的核心优势（2-3条） 2）需要注意的风险点（1-2条） 3）性价比评分（满分10分）4）一句话综合结论。用中文回答，控制在300字以内。';
    var userMessage = '请分析以下房源：\n\n' + propInfo + '\n我的偏好条件：\n' + condInfo;

    callAI(systemPrompt, userMessage, function (result) {
      showModalResult('🤖 AI 分析：' + escapeHtml(prop.name), formatAIResult(result));
    }, function (err) {
      showModalResult('🤖 AI 分析失败', '<p style="color:var(--color-danger);">错误信息：' + escapeHtml(err) + '</p><p style="margin-top:8px;color:var(--color-text-muted);">请检查网络连接后重试</p>');
    });
  }

  function callAIReport() {
    var properties = HouseStorage.getProperties();
    log('callAIReport AI深度对比', { count: properties.length });
    if (properties.length === 0) {
      showToast('请先添加房源信息', 'error');
      return;
    }
    if (properties.length < 2) {
      showToast('至少需要2套房源才能进行AI对比分析', 'info');
      return;
    }

    var cond = collectConditions();
    HouseStorage.saveConditions(cond);

    var propsInfo = '';
    properties.forEach(function (p, i) {
      propsInfo += '--- 房源' + (i + 1) + ' ---\n';
      propsInfo += '名称：' + p.name + '\n';
      propsInfo += '位置：' + p.location + '\n';
      propsInfo += '房型：' + p.roomType + '\n';
      propsInfo += '月租金：' + p.price + '元\n';
      if (p.area) propsInfo += '面积：' + p.area + '㎡\n';
      if (p.floor) propsInfo += '楼层：' + p.floor + '\n';
      if (p.orientation) propsInfo += '朝向：' + p.orientation + '\n';
      if (p.decoration) propsInfo += '装修：' + p.decoration + '\n';
      if (p.facilities && p.facilities.length > 0) propsInfo += '设施：' + p.facilities.join('、') + '\n';
      if (p.remark) propsInfo += '备注：' + p.remark + '\n';
      propsInfo += '\n';
    });

    var condInfo = '硬性条件：\n';
    if (cond.hBudgetMin || cond.hBudgetMax) condInfo += '- 预算：' + (cond.hBudgetMin || '不限') + ' - ' + (cond.hBudgetMax || '不限') + '元/月\n';
    if (cond.hAreaMin || cond.hAreaMax) condInfo += '- 面积：' + (cond.hAreaMin || '不限') + ' - ' + (cond.hAreaMax || '不限') + '㎡\n';
    if (cond.hLocations && cond.hLocations.length > 0) condInfo += '- 期望位置：' + cond.hLocations.join('、') + '\n';
    condInfo += '\n软偏好：\n';
    if (cond.sDecorations && cond.sDecorations.length > 0) condInfo += '- 装修风格偏好：' + cond.sDecorations.join('、') + '\n';
    if (cond.sFacilities && cond.sFacilities.length > 0) condInfo += '- 周边设施偏好：' + cond.sFacilities.join('、') + '\n';
    if (cond.sTransports && cond.sTransports.length > 0) condInfo += '- 交通偏好：' + cond.sTransports.join('、') + '\n';
    if (cond.sOrientation) condInfo += '- 朝向偏好：' + cond.sOrientation + '\n';
    if (cond.sFloorPref) condInfo += '- 楼层偏好：' + cond.sFloorPref + '\n';

    showModalLoading('🤖 AI 正在深度对比 ' + properties.length + ' 套房源...');

    var systemPrompt = '你是一个专业的租房分析顾问。请根据用户提供的多套房源信息和偏好条件，给出详细的对比分析和推荐。要求：1）为每套房源打出综合推荐分（满分10分）并排名 2）对比各房源的核心差异 3）根据用户偏好给出最终推荐（推荐最佳房源并说明理由） 4）给出谈判/看房建议。用中文回答，结构清晰，控制在800字以内。';
    var userMessage = '请对比分析以下房源：\n\n' + propsInfo + '\n我的偏好：\n' + condInfo;

    callAI(systemPrompt, userMessage, function (result) {
      showModalResult('🤖 AI 深度对比分析报告', formatAIResult(result));
    }, function (err) {
      showModalResult('🤖 AI 分析失败', '<p style="color:var(--color-danger);">错误信息：' + escapeHtml(err) + '</p><p style="margin-top:8px;color:var(--color-text-muted);">请检查网络连接后重试</p>');
    });
  }

  function showModalLoading(msg) {
    var modal = $('aiModal');
    modal.querySelector('.ai-modal-title').textContent = '⏳ 分析中';
    modal.querySelector('.ai-modal-body').innerHTML = '<div class="ai-loading"><span class="ai-spinner"></span><p>' + escapeHtml(msg) + '</p></div>';
    modal.style.display = 'flex';
  }

  function showModalResult(title, bodyHtml) {
    var modal = $('aiModal');
    modal.querySelector('.ai-modal-title').textContent = title;
    modal.querySelector('.ai-modal-body').innerHTML = bodyHtml;
    modal.style.display = 'flex';
  }

  function formatAIResult(text) {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/### (.+)/g, '<h4 style="margin-top:12px;margin-bottom:6px;">$1</h4>')
      .replace(/\n\n+/g, '</p><p>')
      .replace(/\n/g, '<br>')
      .replace(/^- (.+)/gm, '<li>$1</li>');
  }

  function stripHtml(html) {
    var div = document.createElement('div');
    div.innerHTML = html;
    var text = div.textContent || div.innerText || '';
    return text.replace(/\s+/g, ' ').trim().substring(0, 6000);
  }

  function tryFetchPage(url, proxyIdx, callback) {
    log('tryFetchPage 尝试抓取', { url: url, proxyIdx: proxyIdx });
    if (proxyIdx >= AI_CONFIG.corsProxies.length) {
      log('tryFetchPage 所有代理均失败');
      callback(null);
      return;
    }
    var proxyUrl = AI_CONFIG.corsProxies[proxyIdx] + encodeURIComponent(url);
    log('tryFetchPage 使用代理', proxyUrl);
    fetch(proxyUrl, { method: 'GET' })
      .then(function (r) {
        log('tryFetchPage 代理响应', { status: r.status });
        if (!r.ok) throw new Error('proxy fail');
        return r.text();
      })
      .then(function (html) {
        var text = stripHtml(html);
        log('tryFetchPage 抓取成功，文本长度', text.length);
        callback(text);
      })
      .catch(function (err) {
        log('tryFetchPage 代理失败', err.message);
        tryFetchPage(url, proxyIdx + 1, callback);
      });
  }

  function smartFill() {
    var webUrl = $('webLink').value.trim();
    log('smartFill 智能识别开始', { url: webUrl });
    if (!webUrl) {
      showToast('请先输入网站链接', 'info');
      return;
    }

    var btn = $('btnSmartFill');
    btn.disabled = true;
    btn.textContent = '⏳ 抓取中...';
    showToast('正在尝试抓取网页内容...', 'info');

    tryFetchPage(webUrl, 0, function (pageText) {
      if (pageText) {
        log('smartFill 抓取成功，开始AI提取');
        doAIExtract(pageText, webUrl, btn);
      } else {
        log('smartFill CORS代理全部失败，尝试AI直连提取');
        btn.textContent = '⏳ AI直连中...';
        showToast('代理抓取失败，正在尝试AI直连分析...', 'info');

        var systemPrompt = '你是一个租房信息提取助手。用户提供了一个租房网站的URL，请你根据你对这个网站/域名的了解，以及URL中可能包含的信息，尝试提取房源关键信息。严格按以下JSON格式返回，字段没有找到的用空字符串""：{"name":"房源标题/名称","location":"位置/区域","roomType":"房型","price":数字月租金,"area":数字面积,"floor":"楼层描述","orientation":"朝向","decoration":"装修情况","contact":"联系方式","remark":"其他重要描述","facilities":["设施1","设施2"]}。只返回JSON，不要任何额外解释。房型从以下选择：一室零厅、一室一厅、二室一厅、二室二厅、三室一厅、三室二厅、四室及以上。设施从以下选择：空调、洗衣机、冰箱、热水器、暖气、WiFi、衣柜、床、沙发、电视、燃气灶、油烟机。如果你无法确定信息，字段填空字符串。';
        var userMessage = '请分析以下租房链接，提取房源信息：\n' + webUrl;

        callAI(systemPrompt, userMessage, function (result) {
          log('smartFill AI直连返回，尝试解析');
          applyAIResult(result, '', webUrl, btn);
        }, function () {
          log('smartFill AI直连也失败，手动粘贴提取兜底');
          btn.disabled = false;
          btn.textContent = '🪄 智能识别填充';
          showToast('自动抓取和AI直连均失败，请手动粘贴网页内容后提取', 'error');
        });
      }
    });
  }

  function handlePasteExtract() {
    var text = $('pasteContent').value.trim();
    log('handlePasteExtract 手动粘贴提取', { textLen: text.length });
    if (!text) {
      showToast('请先粘贴网页内容', 'info');
      return;
    }

    var btn = $('btnPasteExtract');
    btn.disabled = true;
    btn.textContent = '⏳ 提取中...';
    doAIExtract(text.substring(0, 6000), $('webLink').value.trim(), btn);
  }

  function doAIExtract(text, sourceUrl, btn) {
    log('doAIExtract 调用AI提取', { textLen: text.length, sourceUrl: sourceUrl });
    var systemPrompt = '你是一个租房信息提取助手。用户提供了一段网页文本内容（来自租房网站），请从中提取关键信息，严格按以下JSON格式返回，字段没有找到的用空字符串""：{"name":"房源标题/名称","location":"位置/区域","roomType":"房型","price":数字月租金,"area":数字面积,"floor":"楼层描述","orientation":"朝向","decoration":"装修情况","contact":"联系方式","remark":"其他重要描述","facilities":["设施1","设施2"]}。只返回JSON，不要任何额外解释。房型从以下选择：一室零厅、一室一厅、二室一厅、二室二厅、三室一厅、三室二厅、四室及以上。设施从以下选择：空调、洗衣机、冰箱、热水器、暖气、WiFi、衣柜、床、沙发、电视、燃气灶、油烟机。';
    var userMessage = '来源URL：' + sourceUrl + '\n\n网页文本内容：\n' + text;

    callAI(systemPrompt, userMessage, function (result) {
      log('doAIExtract AI返回成功，交给applyAIResult');
      applyAIResult(result, text, sourceUrl, btn);
    }, function (err) {
      log('doAIExtract AI提取失败', err);
      if (btn) { btn.disabled = false; btn.textContent = btn === $('btnSmartFill') ? '🪄 智能识别填充' : '🤖 从粘贴内容提取'; }
      showToast('AI 提取失败：' + err, 'error');
    });
  }

  function applyAIResult(aiText, rawText, sourceUrl, btn) {
    log('applyAIResult AI原始返回', aiText.substring(0, 300));
    var jsonStr = aiText.trim();
    var m = jsonStr.match(/\{[\s\S]*\}/);
    if (m) jsonStr = m[0];

    var data;
    try {
      data = JSON.parse(jsonStr);
    } catch (e) {
      try {
        data = JSON.parse(jsonStr.replace(/,\s*}/g, '}').replace(/,\s*\]/g, ']'));
      } catch (e2) {
        log('applyAIResult JSON解析失败', { jsonStr: jsonStr.substring(0, 200), err: e2.message });
        if (btn) { btn.disabled = false; btn.textContent = btn === $('btnSmartFill') ? '🪄 智能识别填充' : '🤖 从粘贴内容提取'; }
        showToast('AI 返回格式解析失败，请重试', 'error');
        return;
      }
    }

    log('applyAIResult 解析成功，填充字段', data);

    if (data.name) $('name').value = data.name;
    if (data.location) $('location').value = data.location;
    if (data.roomType) $('roomType').value = data.roomType;
    if (data.price > 0) $('price').value = data.price;
    if (data.area > 0) $('area').value = data.area;
    if (data.floor) $('floor').value = data.floor;
    if (data.orientation) $('orientation').value = data.orientation;
    if (data.decoration) $('decoration').value = data.decoration;
    if (data.contact) $('contact').value = data.contact;
    if (data.remark) $('remark').value = data.remark;
    $('remarkCount').textContent = (data.remark || '').length + '/300';

    if (data.facilities && data.facilities.length > 0) {
      var cbs = document.querySelectorAll('#facilityChecks input');
      cbs.forEach(function (cb) {
        cb.checked = data.facilities.indexOf(cb.value) !== -1;
      });
    }

    if (data.imageUrl) {
      $('imageUrl').value = data.imageUrl;
    }

    $('pasteContent').value = '';

    if (btn) { btn.disabled = false; btn.textContent = btn === $('btnSmartFill') ? '🪄 智能识别填充' : '🤖 从粘贴内容提取'; }
    showToast('✅ 信息已自动填充，请核对后保存', 'success');
  }

  // 硬性条件 checkbox grids
  function renderCheckboxGrid(id, items, selected) {
    var el = $(id);
    if (!el) return;
    var html = '';
    items.forEach(function (item) {
      var checked = selected.indexOf(item) !== -1 ? ' checked' : '';
      html += '<label class="checkbox-item">';
      html += '<input type="checkbox" value="' + escapeHtml(item) + '"' + checked + '>';
      html += escapeHtml(item);
      html += '</label>';
    });
    el.innerHTML = html;
  }

  // 偏好checkbox grids  
  function renderPrefCheckboxGrids(cond) {
    renderCheckboxGrid('hRoomTypeChecks', ROOM_TYPES, cond.hRoomTypes || []);
    renderCheckboxGrid('hFacilityChecks', FACILITIES, cond.hFacilities || []);
    renderCheckboxGrid('sDecorationChecks', DECORATIONS, cond.sDecorations || []);
    renderCheckboxGrid('sFacilityChecks', SURROUNDING, cond.sFacilities || []);
    renderCheckboxGrid('sTransportChecks', TRANSPORTS, cond.sTransports || []);
  }

  // 位置标签
  function renderLocationTags(locations) {
    var el = $('locationTags');
    if (!locations || locations.length === 0) {
      el.innerHTML = '<span class="tag-placeholder">尚未添加位置标签</span>';
      return;
    }
    var html = '';
    locations.forEach(function (loc, i) {
      html += '<span class="tag">' + escapeHtml(loc) + '<span class="tag-remove" data-idx="' + i + '">×</span></span>';
    });
    el.innerHTML = html;
    el.querySelectorAll('.tag-remove').forEach(function (span) {
      span.addEventListener('click', function () {
        var idx = parseInt(this.dataset.idx);
        var conds = HouseStorage.getConditions();
        conds.hLocations.splice(idx, 1);
        HouseStorage.saveConditions(conds);
        renderLocationTags(conds.hLocations);
      });
    });
  }

  // 权重滑块
  function renderWeightSliders(weights) {
    var el = $('weightGroups');
    var html = '';
    WEIGHT_ITEMS.forEach(function (item) {
      var val = weights[item.key] || item.def;
      html += '<div class="weight-group">';
      html += '<div class="weight-header">';
      html += '<span class="weight-label">' + item.icon + ' ' + item.label + '</span>';
      html += '<span class="weight-value" id="wv-' + item.key + '">' + val + '%</span>';
      html += '</div>';
      html += '<input type="range" class="weight-slider" data-wkey="' + item.key + '" min="0" max="50" value="' + val + '" step="5">';
      html += '</div>';
    });
    el.innerHTML = html;

    function updateSummary() {
      var total = 0;
      el.querySelectorAll('.weight-slider').forEach(function (s) { total += parseInt(s.value); });
      var sumEl = $('weightSummary');
      if (total === 100) {
        sumEl.textContent = '权重合计: 100%（已平衡）';
        sumEl.style.background = '#f0fdf4';
        sumEl.style.color = '#166534';
      } else {
        sumEl.textContent = '权重合计: ' + total + '%（建议调整为100%）';
        sumEl.style.background = '#fef2f2';
        sumEl.style.color = '#991b1b';
      }
    }

    el.querySelectorAll('.weight-slider').forEach(function (s) {
      s.addEventListener('input', function () {
        $('wv-' + this.dataset.wkey).textContent = this.value + '%';
        updateSummary();
      });
    });

    updateSummary();
  }

  function loadConditions() {
    var cond = HouseStorage.getConditions();
    log('loadConditions 加载条件偏好', cond);
    $('hBudgetMin').value = cond.hBudgetMin || '';
    $('hBudgetMax').value = cond.hBudgetMax || '';
    $('hAreaMin').value = cond.hAreaMin || '';
    $('hAreaMax').value = cond.hAreaMax || '';
    $('hFloor').value = cond.hFloor || '';
    $('sOrientation').value = cond.sOrientation || '';
    $('sFloorPref').value = cond.sFloorPref || '';
    renderLocationTags(cond.hLocations);
    renderPrefCheckboxGrids(cond);
    renderWeightSliders(cond.weights);
  }

  function collectConditions() {
    log('collectConditions 收集条件');
    var cond = {}; 
    cond.hBudgetMin = $('hBudgetMin').value;
    cond.hBudgetMax = $('hBudgetMax').value;
    cond.hAreaMin = $('hAreaMin').value;
    cond.hAreaMax = $('hAreaMax').value;
    cond.hFloor = $('hFloor').value.trim();
    cond.sOrientation = $('sOrientation').value;
    cond.sFloorPref = $('sFloorPref').value;

    cond.hLocations = [];
    $('locationTags').querySelectorAll('.tag').forEach(function (t) {
      var text = t.childNodes[0].textContent;
      cond.hLocations.push(text);
    });

    function getChecked(id) {
      var arr = [];
      var el = $(id);
      if (el) {
        el.querySelectorAll('input:checked').forEach(function (cb) { arr.push(cb.value); });
      }
      return arr;
    }

    cond.hRoomTypes = getChecked('hRoomTypeChecks');
    cond.hFacilities = getChecked('hFacilityChecks');
    cond.sDecorations = getChecked('sDecorationChecks');
    cond.sFacilities = getChecked('sFacilityChecks');
    cond.sTransports = getChecked('sTransportChecks');

    cond.weights = {};
    $('weightGroups').querySelectorAll('.weight-slider').forEach(function (s) {
      cond.weights[s.dataset.wkey] = parseInt(s.value);
    });

    log('collectConditions 收集完成', cond);
    return cond;
  }

  // ===== AI 报告生成 =====
  function generateReport() {
    var properties = HouseStorage.getProperties();
    log('generateReport 生成本地报告', { count: properties.length });
    if (properties.length === 0) {
      showToast('请先添加房源信息', 'error');
      return;
    }

    var cond = collectConditions();
    HouseStorage.saveConditions(cond);

    var scored = properties.map(function (prop) {
      var analysis = analyzeProperty(prop, cond);
      return { property: prop, totalScore: analysis.totalScore, pros: analysis.pros, cons: analysis.cons, scores: analysis.scores };
    });

    scored.sort(function (a, b) { return b.totalScore - a.totalScore; });

    log('generateReport 评分结果', scored.map(function(s) {
      return { name: s.property.name, score: s.totalScore.toFixed(1), prosN: s.pros.length, consN: s.cons.length };
    }));

    var html = '';
    html += '<div class="report-summary">';
    html += '<p><strong>📊 分析概况：</strong>基于你设置的硬性条件和软偏好权重，对 ' + properties.length + ' 套房源进行了综合对比分析。</p>';
    if (scored.length > 0) {
      html += '<p style="margin-top:6px;">🏆 综合得分最高：<strong>「' + escapeHtml(scored[0].property.name) + '」</strong>（' + scored[0].totalScore.toFixed(1) + ' 分）</p>';
    }
    html += '</div>';

    html += '<h3 style="margin-bottom:12px;">📋 综合排名</h3>';
    html += '<ul class="report-ranking">';

    scored.forEach(function (item, index) {
      var rankClass = index === 0 ? 'ranking-1' : index === 1 ? 'ranking-2' : index === 2 ? 'ranking-3' : '';
      var p = item.property;
      var medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '';

      html += '<li class="report-ranking-item">';
      html += '<span class="ranking-badge ' + rankClass + '">' + (index + 1) + '</span>';
      html += '<div class="ranking-info">';
      html += '<span class="ranking-name">' + medal + ' ' + escapeHtml(p.name) + '</span>';
      html += '<span class="ranking-detail">' + escapeHtml(p.roomType) + ' · ' + escapeHtml(p.location) + ' · ' + p.price + '元/月 · ' + (p.area || '?') + '㎡</span>';
      if (p.webLink) {
        html += '<a class="property-card-link" href="' + escapeHtml(p.webLink) + '" target="_blank" rel="noopener" style="margin-left:6px;">🔗</a>';
      }
      html += '</div>';
      var pct = Math.min(item.totalScore, 100);
      html += '<div class="score-bar"><div class="score-bar-fill" style="width:' + pct + '%"></div></div>';
      html += '<span class="ranking-score">' + item.totalScore.toFixed(0) + '</span>';
      html += '</li>';
    });
    html += '</ul>';

    html += '<h3 style="margin:24px 0 14px;">🔍 逐套详细分析</h3>';

    scored.forEach(function (item) {
      var p = item.property;
      html += '<div style="border:1px solid var(--color-border);border-radius:var(--radius-sm);padding:16px;margin-bottom:14px;">';
      html += '<h4 style="margin-bottom:8px;">' + escapeHtml(p.name) + ' <span style="font-weight:400;font-size:0.85rem;color:var(--color-text-secondary);">总得分 ' + item.totalScore.toFixed(1) + '</span></h4>';

      html += '<div style="display:flex;gap:12px;margin-bottom:12px;flex-wrap:wrap;">';
      html += '<div style="flex:1;min-width:200px;padding:10px;border-radius:6px;background:#f0fdf4;border:1px solid #bbf7d0;">';
      html += '<strong style="color:#166534;">✅ 优势</strong>';
      html += '<ul style="margin:6px 0 0 16px;color:#166534;font-size:0.83rem;">';
      item.pros.forEach(function (pro) { html += '<li>' + escapeHtml(pro) + '</li>'; });
      if (item.pros.length === 0) html += '<li style="color:#a7f3d0;">暂无显著优势</li>';
      html += '</ul></div>';

      html += '<div style="flex:1;min-width:200px;padding:10px;border-radius:6px;background:#fef2f2;border:1px solid #fecaca;">';
      html += '<strong style="color:#991b1b;">⚠️ 不足</strong>';
      html += '<ul style="margin:6px 0 0 16px;color:#991b1b;font-size:0.83rem;">';
      item.cons.forEach(function (con) { html += '<li>' + escapeHtml(con) + '</li>'; });
      if (item.cons.length === 0) html += '<li style="color:#fecaca;">暂无显著不足</li>';
      html += '</ul></div></div>';

      html += '<div style="display:flex;flex-wrap:wrap;gap:12px;font-size:0.8rem;color:var(--color-text-secondary);">';
      html += '<span>💰 价格: <strong>' + item.scores.price.toFixed(0) + '</strong></span>';
      html += '<span>📍 位置: <strong>' + item.scores.location.toFixed(0) + '</strong></span>';
      html += '<span>🏠 房型: <strong>' + item.scores.roomType.toFixed(0) + '</strong></span>';
      html += '<span>📐 面积: <strong>' + item.scores.area.toFixed(0) + '</strong></span>';
      html += '<span>🔧 设施: <strong>' + item.scores.facilities.toFixed(0) + '</strong></span>';
      html += '<span>⭐ 偏好: <strong>' + item.scores.preferences.toFixed(0) + '</strong></span>';
      html += '</div></div>';
    });

    html += '<p style="margin-top:20px;color:var(--color-text-muted);font-size:0.78rem;text-align:center;">';
    html += '⚠️ 以上分析基于本地算法生成，仅供参考。实际租房决策请结合实地看房体验和个人判断。';
    html += '</p>';

    html += '<div style="text-align:center;margin-top:16px;">';
    html += '<button class="btn btn-accent" id="btnAIReport" style="font-size:0.95rem;padding:10px 24px;">🤖 AI 深度对比分析</button>';
    html += '</div>';

    $('reportContent').innerHTML = html;
    $('reportContainer').style.display = 'block';

    var aiReportBtn = document.getElementById('btnAIReport');
    if (aiReportBtn) {
      aiReportBtn.addEventListener('click', callAIReport);
    }

    $('reportSection').scrollIntoView({ behavior: 'smooth' });
  }

  function analyzeProperty(prop, cond) {
    log('analyzeProperty 分析房源', { name: prop.name, price: prop.price });
    var pros = [];
    var cons = [];
    var scores = {};

    // 价格评分 (20%)
    var priceScore = 60;
    var price = prop.price || 0;
    var bMin = parseInt(cond.hBudgetMin) || 0;
    var bMax = parseInt(cond.hBudgetMax) || 0;

    if (bMax > 0 && price > bMax) {
      var over = price - bMax;
      priceScore = Math.max(0, 60 - over / bMax * 40);
      cons.push('月租 ' + price + ' 元，超出预算上限 ' + bMax + ' 元');
    } else if (bMax > 0 && price <= bMax) {
      var under = bMax - price;
      var ratio = Math.min(under / bMax, 1);
      priceScore = 60 + ratio * 40;
      pros.push('月租 ' + price + ' 元，在预算 ' + bMax + ' 元以内（省 ' + under + ' 元）');
    } else {
      if (price <= 3000) { priceScore = 90; pros.push('租金非常实惠（' + price + ' 元/月）'); }
      else if (price <= 5000) { priceScore = 75; pros.push('租金合理（' + price + ' 元/月）'); }
      else if (price <= 8000) { priceScore = 55; }
      else { priceScore = 35; cons.push('月租 ' + price + ' 元，价格偏高'); }
    }
    scores.price = Math.max(0, Math.min(100, priceScore));

    // 位置评分 (25%)
    var locationScore = 50;
    var locs = cond.hLocations || [];
    var matchedLoc = false;
    if (locs.length > 0) {
      var locLower = prop.location.toLowerCase();
      for (var i = 0; i < locs.length; i++) {
        if (locLower.indexOf(locs[i].toLowerCase()) !== -1) {
          locationScore = 90;
          matchedLoc = true;
          pros.push('位于 ' + locs[i] + '，匹配期望位置');
          break;
        }
      }
      if (!matchedLoc) {
        locationScore = 30;
        cons.push('不在期望位置范围内');
      }
    } else {
      locationScore = 65;
    }
    scores.location = locationScore;

    // 房型评分 (15%)
    var typeScore = 50;
    var types = cond.hRoomTypes || [];
    if (types.length > 0) {
      if (types.indexOf(prop.roomType) !== -1) {
        typeScore = 90;
        pros.push('房型 ' + prop.roomType + ' 匹配要求');
      } else {
        typeScore = 25;
        cons.push('房型 ' + prop.roomType + ' 不匹配期望房型');
      }
    } else {
      typeScore = 65;
    }
    scores.roomType = typeScore;

    // 面积评分 (10%)
    var areaScore = 50;
    var area = prop.area || 0;
    var aMin = parseInt(cond.hAreaMin) || 0;
    var aMax = parseInt(cond.hAreaMax) || 0;
    if (aMin > 0 && area < aMin) {
      areaScore = Math.max(10, 50 - (aMin - area) / aMin * 40);
      cons.push('面积 ' + area + '㎡ 不满足最低 ' + aMin + '㎡ 要求');
    } else if (aMin > 0 && area >= aMin) {
      areaScore = 60 + Math.min((area - aMin) / aMin * 30, 30);
      pros.push('面积 ' + area + '㎡ 满足最低 ' + aMin + '㎡ 要求');
    } else if (area > 0) {
      areaScore = 50 + Math.min(area / 120 * 30, 30);
    } else {
      areaScore = 40;
      cons.push('未填写面积信息');
    }
    scores.area = Math.max(0, Math.min(100, areaScore));

    // 设施评分 (15%)
    var facScore = 40;
    var hFacs = cond.hFacilities || [];
    var propFacs = prop.facilities || [];
    if (hFacs.length > 0) {
      var missing = hFacs.filter(function (f) { return propFacs.indexOf(f) === -1; });
      var matchCount = hFacs.length - missing.length;
      if (matchCount === hFacs.length) {
        facScore = 95;
        pros.push('配套设施完全满足硬性要求');
      } else if (matchCount > 0) {
        facScore = 30 + (matchCount / hFacs.length) * 60;
        cons.push('缺少必要设施：' + missing.join('、'));
      } else {
        facScore = 15;
        cons.push('不满足必要设施要求');
      }
    } else {
      facScore = 30 + Math.min(propFacs.length * 5, 45);
      if (propFacs.length >= 6) pros.push('配套设施较齐全（' + propFacs.length + '项）');
    }
    scores.facilities = Math.max(0, Math.min(100, facScore));

    // 软偏好评分 (15%)
    var prefScore = 40;
    var w = cond.weights || {};

    // 装修偏好
    var decs = cond.sDecorations || [];
    if (decs.length > 0 && prop.decoration && decs.indexOf(prop.decoration) !== -1) {
      prefScore += (w.decoration || 20) / 100 * 30;
      pros.push('装修情况「' + prop.decoration + '」符合偏好');
    }

    // 朝向偏好
    if (cond.sOrientation && prop.orientation === cond.sOrientation) {
      prefScore += (w.orientation || 10) / 100 * 20;
      pros.push('朝向 ' + prop.orientation + ' 符合偏好');
    }

    // 楼层偏好
    if (cond.sFloorPref && prop.floor) {
      var floorPref = cond.sFloorPref;
      var floorText = prop.floor.toLowerCase();
      if ((floorPref === '低层' && (floorText.indexOf('1') === 0 || floorText.indexOf('2') === 0 || floorText.indexOf('3') === 0))
        || (floorPref === '高层' && (floorText.indexOf('1') >= 0))
        || (floorText.indexOf(floorPref) !== -1)) {
        prefScore += (w.floor || 5) / 100 * 10;
        pros.push('楼层偏好匹配');
      }
    }

    // 交通/设施/周边 从备注中匹配
    var remark = (prop.remark || '').toLowerCase();
    var trans = cond.sTransports || [];
    var transMatch = 0;
    trans.forEach(function (t) {
      if (remark.indexOf(t.toLowerCase()) !== -1) transMatch++;
    });
    if (transMatch > 0) {
      prefScore += (w.transportation || 30) / 100 * transMatch / Math.max(trans.length, 1) * 25;
      pros.push('备注提及交通便利信息');
    }

    var facs = cond.sFacilities || [];
    var facMatch = 0;
    facs.forEach(function (f) {
      if (remark.indexOf(f.toLowerCase()) !== -1) facMatch++;
    });
    if (facMatch > 0) {
      prefScore += (w.facilities || 25) / 100 * facMatch / Math.max(facs.length, 1) * 25;
      pros.push('备注提及周边设施');
    }

    // 安静程度从备注匹配
    if (remark.indexOf('安静') !== -1 || remark.indexOf('不吵') !== -1) {
      prefScore += (w.quiet || 10) / 100 * 15;
      pros.push('环境安静');
    }
    if (remark.indexOf('吵') !== -1 && remark.indexOf('不吵') === -1) {
      cons.push('备注提到可能较吵');
    }

    scores.preferences = Math.min(100, prefScore);

    // 综合得分（权重分配）
    var totalScore
      = scores.price * 0.20
      + scores.location * 0.25
      + scores.roomType * 0.15
      + scores.area * 0.10
      + scores.facilities * 0.15
      + scores.preferences * 0.15;

    log('analyzeProperty 结果', { totalScore: totalScore.toFixed(1), scores: scores, pros: pros.length, cons: cons.length });
    return { totalScore: totalScore, pros: pros, cons: cons, scores: scores };
  }

  // ===== 事件绑定 =====
  function init() {
    // 房源表单提交
    $('houseForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var data = getFormData();
      var err = validateForm(data);
      if (err) { log('表单验证失败', err); showToast(err, 'error'); return; }

      if (editingId !== null) {
        log('更新房源', { id: editingId, name: data.name });
        HouseStorage.updateProperty(editingId, data);
        showToast('房源更新成功', 'success');
      } else {
        log('新增房源', { name: data.name });
        HouseStorage.addProperty(data);
        showToast('房源保存成功', 'success');
      }
      resetForm();
      renderPropertyList();
    });

    // 取消编辑
    $('btnCancel').addEventListener('click', function () {
      resetForm();
    });

    // 清空全部
    $('btnClearAll').addEventListener('click', function () {
      if (HouseStorage.getProperties().length === 0) return;
      if (confirm('确定要清空所有房源数据吗？此操作不可恢复。')) {
        HouseStorage.clearProperties();
        resetForm();
        renderPropertyList();
        showToast('所有房源已清空', 'info');
      }
    });

    // 备注字数统计
    $('remark').addEventListener('input', function () {
      $('remarkCount').textContent = this.value.length + '/300';
    });

    // 位置标签输入
    var locInput = $('inputLocationTag');
    locInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var val = this.value.trim();
        if (!val) return;
        var conds = HouseStorage.getConditions();
        if (conds.hLocations.indexOf(val) !== -1) { showToast('该位置已添加', 'info'); return; }
        conds.hLocations.push(val);
        HouseStorage.saveConditions(conds);
        renderLocationTags(conds.hLocations);
        this.value = '';
      }
    });

    // 保存条件偏好
    $('btnSavePrefs').addEventListener('click', function () {
      var conds = collectConditions();
      HouseStorage.saveConditions(conds);
      showToast('条件偏好已保存', 'success');
    });

    // 恢复默认
    $('btnResetPrefs').addEventListener('click', function () {
      localStorage.removeItem('rental_conditions');
      loadConditions();
      showToast('已恢复默认设置', 'info');
    });

    // 图片预览
    $('btnPreviewImage').addEventListener('click', function () {
      var url = $('imageUrl').value.trim();
      if (!url) { showToast('请先输入图片链接', 'info'); return; }
      $('imagePreviewImg').src = url;
      $('imagePreview').style.display = '';
    });
    $('btnRemovePreview').addEventListener('click', function () {
      $('imagePreviewImg').src = '';
      $('imagePreview').style.display = 'none';
    });

    // 生成报告
    $('btnGenReport').addEventListener('click', generateReport);

    // 智能识别填充
    $('btnSmartFill').addEventListener('click', smartFill);
    $('btnPasteExtract').addEventListener('click', handlePasteExtract);
    $('btnHidePaste').addEventListener('click', function () {
      var ta = $('pasteContent');
      var btn = $('btnHidePaste');
      if (ta.style.display === 'none') {
        ta.style.display = '';
        btn.textContent = '折叠';
      } else {
        ta.style.display = 'none';
        btn.textContent = '展开';
      }
    });

    // 关闭报告
    $('btnCloseReport').addEventListener('click', function () {
      $('reportContainer').style.display = 'none';
      $('reportSection').scrollIntoView({ behavior: 'smooth' });
    });

    // 关闭AI弹窗
    $('btnCloseAI').addEventListener('click', function () {
      $('aiModal').style.display = 'none';
    });
    $('aiModal').addEventListener('click', function (e) {
      if (e.target === this) { this.style.display = 'none'; }
    });

    // 初始化
    log('init 应用启动');
    renderPropertyList();
    loadConditions();
    log('init 初始化完成');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
