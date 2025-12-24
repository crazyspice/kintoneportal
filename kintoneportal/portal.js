(function () {
  'use strict';

  const NOTICE_APP_ID = 1621; // お知らせアプリID
  const LIMIT = 10; // 表示件数（FHD以上では10件、通常は15件）
  const NEW_DAYS = 7; // NEWマーク表示期間（日）
  const MAX_RETRIES = 3; // 最大リトライ回数
  const RETRY_DELAY = 1000; // リトライ間隔（ミリ秒）

  // タグマッピング - タグの値に応じて色を分類
  const TAG_MAP = {
    'フロー': 'flow',
    'お知らせ': 'notice',
    'アプリ': 'app'
  };

  // ロード状態を管理するフラグ
  let isLoaded = false;
  let isLoading = false;

  // お知らせを読み込む関数（リトライ機能付き）
  function loadNews(retryCount = 0) {
    // 既に読み込み済みの場合はスキップ
    if (isLoaded) {
      console.log('✅ お知らせは既に読み込み済みです。スキップします。');
      return;
    }

    // 既に読み込み中の場合はスキップ
    if (isLoading) {
      console.log('⏳ お知らせは既に読み込み中です。スキップします。');
      return;
    }

    const newsList = document.querySelector('.news-list');
    if (!newsList) {
      // 要素がない場合は少し待ってリトライ
      if (retryCount < MAX_RETRIES) {
        console.log('⏳ news-list要素が見つかりません。リトライ中...', retryCount + 1);
        setTimeout(function() {
          loadNews(retryCount + 1);
        }, RETRY_DELAY);
      }
      return;
    }

    // 読み込み中フラグを立てる
    isLoading = true;

    // ローディング表示
    newsList.innerHTML = '<li style="text-align: center; padding: 20px; color: #999;">読み込み中...</li>';

    // API呼び出し（リトライ機能付き）
    fetchNewsWithRetry(newsList, retryCount);
  }

  // リトライ機能付きAPI呼び出し
  function fetchNewsWithRetry(newsList, retryCount = 0) {
    kintone.api(
      kintone.api.url('/k/v1/records', true),
      'GET',
      {
        app: NOTICE_APP_ID,
        query: `order by 公開日 desc limit ${LIMIT}`
      }
    ).then(function (resp) {
      
      // デバッグ用：取得したデータを確認
      console.log('✅ お知らせ取得成功 - レコード数:', resp.records.length);
      if (resp.records.length > 0) {
        console.log('最初のレコード:', resp.records[0]);
      }

      // 成功フラグを立てる
      isLoaded = true;
      isLoading = false;

      // データがない場合
      if (resp.records.length === 0) {
        newsList.innerHTML = '<li style="text-align: center; padding: 20px; color: #999;">お知らせはありません</li>';
        return;
      }

      const today = new Date();
      newsList.innerHTML = ''; // ローディング表示をクリア

      resp.records.forEach(function (record) {
        
        try {
          const title = record.タイトル.value;
          const publishDateStr = record.公開日.value;
          if (!publishDateStr) return;

        // タグフィールドからすべてのタグを取得
        let tagLabels = '';
        
        // タグフィールドが存在する場合の処理
        if (record.タグ && record.タグ.value) {
          const tagValue = record.タグ.value;
          
          // ドロップダウン（単一選択）の場合：文字列
          if (typeof tagValue === 'string' && tagValue !== '') {
            const tagClass = TAG_MAP[tagValue] || 'other';
            tagLabels = '<span class="news-category news-category--' + tagClass + '">' + tagValue + '</span>';
          }
          // チェックボックス、ドロップダウン（複数選択）の場合：配列
          else if (Array.isArray(tagValue) && tagValue.length > 0) {
            tagLabels = tagValue.map(function(tag) {
              const tagClass = TAG_MAP[tag] || 'other';
              return '<span class="news-category news-category--' + tagClass + '">' + tag + '</span>';
            }).join('');
          }
          // 値がない場合
          else {
            tagLabels = '<span class="news-category news-category--notice">お知らせ</span>';
          }
        } else {
          // タグフィールドがない場合は「お知らせ」をデフォルトに
          tagLabels = '<span class="news-category news-category--notice">お知らせ</span>';
        }

        const publishDate = new Date(publishDateStr);
        const formattedDate =
          publishDate.getFullYear() + '.' +
          String(publishDate.getMonth() + 1).padStart(2, '0') + '.' +
          String(publishDate.getDate()).padStart(2, '0');

        // NEWマークの判定（公開日から7日以内）
        const diffDays = (today - publishDate) / (1000 * 60 * 60 * 24);
        const isNew = diffDays <= NEW_DAYS && diffDays >= 0;

        const detailUrl =
          location.origin +
          '/k/' +
          NOTICE_APP_ID +
          '/show#record=' +
          record.$id.value;

        const li = document.createElement('li');
        li.className = 'news-item';

        li.innerHTML = `
          <a class="news-link" href="${detailUrl}">
            <span class="news-date">${formattedDate}</span>
            ${tagLabels}
            ${isNew ? '<span class="news-new-badge">NEW</span>' : ''}
            <span class="news-title">${title}</span>
          </a>
        `;

        newsList.appendChild(li);
        
        } catch (error) {
          console.error('⚠️ レコード処理エラー:', error, record);
          // エラーが発生してもスキップして続行
        }
      });
    }).catch(function (error) {
      console.error('❌ お知らせの取得に失敗しました:', error);
      
      // 読み込み中フラグを解除
      isLoading = false;
      
      // リトライ処理
      if (retryCount < MAX_RETRIES) {
        console.log('🔄 リトライ中... (' + (retryCount + 1) + '/' + MAX_RETRIES + ')');
        setTimeout(function() {
          isLoading = true; // リトライ時に再度フラグを立てる
          fetchNewsWithRetry(newsList, retryCount + 1);
        }, RETRY_DELAY);
      } else {
        // 最大リトライ回数に達した場合
        console.error('❌ 最大リトライ回数に達しました');
        newsList.innerHTML = '<li style="text-align: center; padding: 20px; color: #e74c3c;">お知らせを読み込めませんでした。<br><a href="javascript:location.reload();" style="color: #3498db; text-decoration: underline;">ページを再読み込み</a>してください。</li>';
      }
    });
  }

  // 最優先で実行：即座にloadNewsを呼び出し
  console.log('📢 お知らせ取得処理を開始します...');
  
  // 方法1: 即座に実行（最優先）
  setTimeout(function() {
    loadNews();
  }, 0);

  // 方法2: portal.showイベントで実行（ポータル切り替え時に必ずリセット＆再取得）
  kintone.events.on('portal.show', function () {
    console.log('🔔 portal.show イベント発火 - フラグをリセットして再取得');
    
    // フラグをリセット（サブポータル→メインポータル移動時の取得失敗を防ぐ）
    isLoaded = false;
    isLoading = false;
    
    // お知らせを再取得
    loadNews();
  });

  // 方法3: ページ読み込み時にも実行（リフレッシュ対応・まだ成功していない場合のみ）
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      if (!isLoaded) {
        console.log('🔔 DOMContentLoaded イベント発火 - お知らせ読み込み試行');
        loadNews();
      } else {
        console.log('✅ DOMContentLoaded イベント発火 - お知らせは既に読み込み済み');
      }
    });
  } else {
    // DOMContentLoadedが既に発火している場合は即実行
    if (!isLoaded) {
      console.log('🔔 DOM既に読み込み済み、即実行');
      loadNews();
    }
  }
})();
