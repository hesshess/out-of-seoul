# 날짜를 수집 스크립트에 넘기고, 성공하면 R2에 올려요.
node collectors/merge-tours.ts "$@" && \
  npx wrangler r2 object put out-of-seoul-tours/tours-collected.json \
    --file data/tours-collected.json \
    --content-type application/json \
    --remote