#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
极简 Chrome DevTools Protocol 客户端（仅用标准库，无第三方依赖）

用途：连接 WebView2 暴露的本地调试端口，在 Tauri 应用页面里执行 JS。
支持：GET /json/list 枚举页面、WebSocket 文本帧收发、带 id 的请求响应匹配。
"""

import base64
import json
import os
import socket
import struct
import time
import urllib.request

DEFAULT_PORT = 9222


def _http_json(path, port=DEFAULT_PORT, timeout=5):
    url = "http://127.0.0.1:%d%s" % (port, path)
    with urllib.request.urlopen(url, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", "ignore"))


def list_pages(port=DEFAULT_PORT):
    """返回所有 page 类型目标（含 webSocketDebuggerUrl）"""
    try:
        targets = _http_json("/json/list", port)
    except Exception:
        return []
    return [t for t in targets if t.get("type") == "page" and t.get("webSocketDebuggerUrl")]


def wait_for_port(port=DEFAULT_PORT, timeout=40.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        if list_pages(port):
            return True
        time.sleep(0.4)
    return False


class WS:
    """最小可用 WebSocket 客户端（RFC6455，仅文本帧）"""

    def __init__(self, url, timeout=15.0):
        # ws://host:port/path
        assert url.startswith("ws://"), url
        rest = url[5:]
        hostport, _, path = rest.partition("/")
        path = "/" + path
        host, _, port = hostport.partition(":")
        port = int(port or 80)

        self.sock = socket.create_connection((host, port), timeout=timeout)
        self.sock.settimeout(timeout)
        key = base64.b64encode(os.urandom(16)).decode()
        req = (
            "GET %s HTTP/1.1\r\n"
            "Host: %s\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            "Sec-WebSocket-Key: %s\r\n"
            "Sec-WebSocket-Version: 13\r\n"
            "\r\n" % (path, hostport, key)
        )
        self.sock.sendall(req.encode())

        buf = b""
        while b"\r\n\r\n" not in buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise RuntimeError("WebSocket 握手失败：连接被关闭")
            buf += chunk
        head, _, self._buf = buf.partition(b"\r\n\r\n")
        if b" 101 " not in head.split(b"\r\n")[0]:
            raise RuntimeError("WebSocket 握手失败：%r" % head[:120])

        self._id = 0
        self._pending = {}

    # ---- 帧处理 ----
    def _read_exact(self, n):
        while len(self._buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise RuntimeError("连接已断开")
            self._buf += chunk
        out, self._buf = self._buf[:n], self._buf[n:]
        return out

    def _recv_frame(self):
        b1, b2 = self._read_exact(2)
        fin = b1 & 0x80
        opcode = b1 & 0x0F
        masked = b2 & 0x80
        length = b2 & 0x7F
        if length == 126:
            length = struct.unpack(">H", self._read_exact(2))[0]
        elif length == 127:
            length = struct.unpack(">Q", self._read_exact(8))[0]
        mask = self._read_exact(4) if masked else None
        payload = self._read_exact(length)
        if mask:
            payload = bytes(c ^ mask[i % 4] for i, c in enumerate(payload))
        return fin, opcode, payload

    def recv_message(self):
        """返回完整文本消息（自动拼接续帧、自动回 pong）"""
        parts = []
        while True:
            fin, opcode, payload = self._recv_frame()
            if opcode == 0x9:  # ping
                self._send_frame(0xA, payload)
                continue
            if opcode == 0xA:  # pong
                continue
            if opcode == 0x8:  # close
                raise RuntimeError("服务端关闭连接")
            parts.append(payload)
            if fin:
                break
        return b"".join(parts).decode("utf-8", "ignore")

    def _send_frame(self, opcode, data):
        header = bytearray()
        header.append(0x80 | opcode)
        n = len(data)
        mask_bit = 0x80
        if n < 126:
            header.append(mask_bit | n)
        elif n < 65536:
            header.append(mask_bit | 126)
            header += struct.pack(">H", n)
        else:
            header.append(mask_bit | 127)
            header += struct.pack(">Q", n)
        mask = os.urandom(4)
        header += mask
        masked = bytes(c ^ mask[i % 4] for i, c in enumerate(data))
        self.sock.sendall(bytes(header) + masked)

    def send_text(self, text):
        self._send_frame(0x1, text.encode("utf-8"))

    # ---- CDP 调用 ----
    def call(self, method, params=None, timeout=20.0):
        self._id += 1
        mid = self._id
        self.send_text(json.dumps({"id": mid, "method": method, "params": params or {}}))
        old = self.sock.gettimeout()
        self.sock.settimeout(timeout)
        try:
            while True:
                msg = json.loads(self.recv_message())
                if msg.get("id") == mid:
                    if "error" in msg:
                        raise RuntimeError("%s 失败：%s" % (method, msg["error"]))
                    return msg.get("result", {})
                # 其它事件忽略
        finally:
            self.sock.settimeout(old)

    def evaluate(self, expression, await_promise=False, timeout=20.0):
        r = self.call(
            "Runtime.evaluate",
            {
                "expression": expression,
                "returnByValue": True,
                "awaitPromise": await_promise,
                "userGesture": True,
            },
            timeout=timeout,
        )
        res = r.get("result", {})
        if r.get("exceptionDetails"):
            raise RuntimeError("JS 异常：%s" % json.dumps(r["exceptionDetails"])[:300])
        return res.get("value")

    def close(self):
        try:
            self._send_frame(0x8, b"")
        except Exception:
            pass
        try:
            self.sock.close()
        except Exception:
            pass


def connect_first(port=DEFAULT_PORT, url_filter=None):
    for t in list_pages(port):
        if url_filter and url_filter not in (t.get("url") or ""):
            continue
        return WS(t["webSocketDebuggerUrl"]), t
    return None, None


if __name__ == "__main__":
    ok = wait_for_port()
    print("调试端口可用:", ok)
    for t in list_pages():
        print(t.get("title"), "|", t.get("url"), "|", t.get("id")[:20])
