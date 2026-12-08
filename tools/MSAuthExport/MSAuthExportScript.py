#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Microsoft Authenticator PhoneFactor 資料庫匯出為 otpauth:// 格式

使用方法:
  python3 tools/MSAuthExport/MSAuthExportScript.py

輸出檔案:
  msauth-export-<timestamp>.txt（在指令碼目錄生成）

詳細說明請參考: tools/MSAuthExport/README.md
"""

import sqlite3
import os
import sys
import base64
from datetime import datetime
from urllib.parse import quote


def base64_to_base32(base64_str):
    """
    將 Base64 編碼的字串轉換為 Base32 編碼
    用於處理 Microsoft 個人帳戶（account_type=1）的金鑰
    """
    try:
        # 解碼 Base64
        decoded_bytes = base64.b64decode(base64_str)

        # Base32 字母表
        base32_alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

        # 轉換為 Base32
        result = []
        bits = 0
        bit_count = 0

        for byte in decoded_bytes:
            bits = (bits << 8) | byte
            bit_count += 8

            while bit_count >= 5:
                bit_count -= 5
                index = (bits >> bit_count) & 0x1F
                result.append(base32_alphabet[index])

        # 處理剩餘的位
        if bit_count > 0:
            index = (bits << (5 - bit_count)) & 0x1F
            result.append(base32_alphabet[index])

        return ''.join(result)
    except Exception as e:
        print(f'Base64 轉換錯誤: {e}')
        return None


# 資料庫路徑（固定位置）
script_dir = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(script_dir, 'databases', 'PhoneFactor')

if not os.path.exists(DB_PATH):
    print('錯誤: 未找到 PhoneFactor 資料庫檔案')
    print('\n請將資料庫檔案放在: tools/MSAuthExport/databases/PhoneFactor')
    print('提示: 如果有 PhoneFactor-shm 和 PhoneFactor-wal 檔案，請一起復制')
    print('     （指令碼執行時會自動合併 WAL 檔案到主資料庫）')
    print('\n詳細說明請參考: tools/MSAuthExport/README.md')
    sys.exit(1)

DB_PATH = os.path.normpath(DB_PATH)

# 生成輸出檔名（帶時間戳），確保在指令碼目錄下建立
timestamp = datetime.now().strftime('%Y-%m-%d-%H%M%S')
output_filename = f'msauth-export-{timestamp}.txt'
OUTPUT_FILE = os.path.join(script_dir, output_filename)

print('=' * 60)
print('Microsoft Authenticator 匯出工具')
print('=' * 60)
print(f'輸出檔案: {OUTPUT_FILE}')
print('=' * 60)

# 連線到 SQLite 資料庫
try:
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    # 查詢所有有效帳戶（包括所有 account_type）
    cursor.execute("""
        SELECT name, username, oath_secret_key, account_type
        FROM accounts
        WHERE oath_secret_key IS NOT NULL
          AND oath_secret_key != ''
        ORDER BY account_type, name, username
    """)

    rows = cursor.fetchall()

    if not rows:
        print('\n未找到任何有效帳戶')
        conn.close()
        sys.exit(0)

    print(f'\n找到 {len(rows)} 個有效帳戶\n')

    # 生成 otpauth:// URLs
    otpauth_urls = []

    for index, row in enumerate(rows, 1):
        name, username, secret_key, account_type = row

        # 根據 account_type 處理金鑰
        if account_type == 1:
            # Microsoft 個人帳戶，需要 Base64 → Base32 轉換
            secret_cleaned = secret_key.replace(' ', '').replace('\t', '').replace('\n', '').replace('\r', '')
            secret = base64_to_base32(secret_cleaned)
            if secret is None:
                print(f'  [{index:2d}] 轉換失敗，跳過: {name or "Unknown"} {username or ""}')
                continue
            account_type_label = '(account_type=1, Microsoft)'
        elif account_type == 2:
            # 企業帳戶，使用 SHA256
            secret = secret_key.replace(' ', '').replace('\t', '').replace('\n', '').replace('\r', '').upper()
            account_type_label = '(account_type=2, SHA256)'
        else:
            # 標準 TOTP 帳戶 (account_type=0)
            secret = secret_key.replace(' ', '').replace('\t', '').replace('\n', '').replace('\r', '').upper()
            account_type_label = '(account_type=0)'

        # URL 編碼
        issuer = name or 'Unknown'
        account = username or ''

        issuer_encoded = quote(issuer)
        account_encoded = quote(account) if account else ''

        # 建置 label（格式：issuer:account）
        if account:
            label = f'{issuer_encoded}:{account_encoded}'
        else:
            label = issuer_encoded

        # 根據 account_type 選擇演算法
        algorithm = 'SHA256' if account_type == 2 else 'SHA1'

        # 建置 otpauth:// URL
        otpauth_url = f'otpauth://totp/{label}?secret={secret}&digits=6&period=30&algorithm={algorithm}&issuer={issuer_encoded}'

        otpauth_urls.append(otpauth_url)

        # 顯示進度
        try:
            display_issuer = issuer[:24] if len(issuer) <= 26 else issuer[:24] + '..'
            display_account = account[:24] if len(account) <= 26 else account[:24] + '..'
            print(f'  [{index:2d}] {display_issuer.ljust(26)} {display_account.ljust(26)} {account_type_label}')
        except (UnicodeEncodeError, UnicodeDecodeError):
            print(f'  [{index:2d}] [Account {index}] {account_type_label}')

    # 寫入檔案
    with open(OUTPUT_FILE, 'w', encoding='utf-8') as f:
        for url in otpauth_urls:
            f.write(url + '\n')

    conn.close()

    print('\n' + '=' * 60)
    print(f'成功匯出 {len(otpauth_urls)} 個帳戶到檔案: {OUTPUT_FILE}')
    print('=' * 60)
    print('\n下一步操作:')
    print('  1. 在 2FA Manager 中點選 "匯入" 按鈕')
    print(f'  2. 選擇或拖拽檔案: {OUTPUT_FILE}')
    print(f'  3. 應該成功匯入所有 {len(otpauth_urls)} 個帳戶\n')

except sqlite3.Error as e:
    print(f'\n資料庫錯誤: {e}')
    sys.exit(1)
except Exception as e:
    print(f'\n錯誤: {e}')
    sys.exit(1)
