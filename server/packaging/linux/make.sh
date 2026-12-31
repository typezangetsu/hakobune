#!/usr/bin/env bash
# make.sh <version> <the linux program> <folder for the packages>: the .deb (dpkg-deb) and the pacman package (makepkg in an
# Arch container; DOCKER_ON=<ssh host> uses another computer's docker).
set -euo pipefail
v=$1 bin=$(realpath "$2"); mkdir -p "$3"; out=$(realpath "$3"); cd "$(dirname "$0")"
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
install -Dm755 "$bin" "$t/deb/usr/bin/hakobune-server"
install -Dm644 hakobune-server.service "$t/deb/usr/lib/systemd/system/hakobune-server.service"
install -Dm644 sysusers.conf "$t/deb/usr/lib/sysusers.d/hakobune-server.conf"
install -Dm600 hakobune-server.conf "$t/deb/etc/hakobune-server.conf"
install -Dm644 ../../../ui/licenses.txt "$t/deb/usr/share/doc/hakobune-server/copyright"
mkdir "$t/deb/DEBIAN"; echo /etc/hakobune-server.conf > "$t/deb/DEBIAN/conffiles"
cat > "$t/deb/DEBIAN/control" <<X
Package: hakobune-server
Version: $v
Architecture: amd64
Maintainer: zangetsu
Section: web
Priority: optional
Homepage: https://github.com/typezangetsu/hakobune
Installed-Size: $(du -sk "$t/deb/usr" | cut -f1)
Depends: libc6 (>= 2.34), libgcc-s1, passwd
Conflicts: hitsu
Replaces: hitsu
Description: Self-hosted server of Hakobune
 Keeps a Hakobune library in one place and serves it to every
 browser and Hakobune app on the network.
X
cat > "$t/deb/DEBIAN/postinst" <<'X'
#!/bin/sh
set -e
if [ "$1" = configure ]; then
  getent passwd hakobune-server >/dev/null || useradd --system --user-group --home-dir /var/lib/hakobune-server --no-create-home --shell /usr/sbin/nologin hakobune-server
  if [ -d /run/systemd/system ]; then systemctl daemon-reload; [ -z "$2" ] || systemctl try-restart hakobune-server.service || true; fi
  if [ -z "$2" ]; then
    echo "Start Hakobune with: sudo systemctl enable --now hakobune-server   (then http://<this computer's address>:8550)"
    echo "Whoever opens it first makes the first account and becomes its admin, so do that right away."
  fi
fi
X
cat > "$t/deb/DEBIAN/prerm" <<'X'
#!/bin/sh
set -e
if [ "$1" = remove ] && [ -d /run/systemd/system ]; then systemctl disable --now hakobune-server.service || true; fi
X
chmod 755 "$t/deb/DEBIAN/postinst" "$t/deb/DEBIAN/prerm"
dpkg-deb --root-owner-group --build "$t/deb" "$out/hakobune-server-$v-linux.deb" >/dev/null
mkdir "$t/arch"; cp hakobune-server.service sysusers.conf hakobune-server.conf hakobune-server.install ../../../ui/licenses.txt "$t/arch/"; cp "$bin" "$t/arch/hakobune-server"
sed "s/^pkgver=.*/pkgver=$v/" PKGBUILD > "$t/arch/PKGBUILD"
run() { if [ -n "${DOCKER_ON:-}" ]; then ssh "$DOCKER_ON" "$(printf '%q ' docker run --rm -i "$@")"; else docker run --rm -i "$@"; fi; }
tar -C "$t/arch" -c . | run archlinux:latest sh -ec 'exec 3>&1 >&2; pacman -Sy --noconfirm --needed fakeroot binutils >/dev/null 2>&1; useradd -m b; mkdir /b; bsdtar xf - -C /b; chown -R b /b
  cd /b; su b -c "makepkg -f --nodeps" >/dev/null; bsdtar cf - *.pkg.tar.zst >&3' | tar -C "$out" -x
ls -l "$out" | grep "hakobune-server-$v"
