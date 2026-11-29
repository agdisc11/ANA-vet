# MySQL de Vai-Vet en Render (servicio privado con disco en /var/lib/mysql).
# 8.4 es la versión LTS de MySQL.
FROM mysql:8.4

COPY vaivet.cnf /etc/mysql/conf.d/vaivet.cnf
COPY arrancar.sh /usr/local/bin/arrancar.sh
RUN chmod +x /usr/local/bin/arrancar.sh

ENTRYPOINT ["arrancar.sh"]
CMD ["mysqld"]
