const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const express = require('express')
const cors = require('cors')
const app = express()
require('dotenv').config()
const port = process.env.PORT || 3000
app.use(express.json())
app.use(cors())



const client = new MongoClient(process.env.MONGODB_URI, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

async function run() {
    try {
        const database = client.db("NewsWeek")
        const ArticleCollection = database.collection("Article")
        app.post("/article", async (req, res) => {
            const data = req.body;
            try {
                const result = await ArticleCollection.insertOne(data);
                res.status(200).send(result)
            }
            catch {
                res.status(500).send("Failed to add article")
            }
        });
        app.get("/articles", async (req, res) => {
            const email = req.query.email;
            const params = req.query.id;
            console.log(params)
            // console.log("dmnj",params)
            try {
                if (email) {
                    const result = await ArticleCollection.find({ email: email }).toArray();
                    return res.status(200).send(result);
                }
                if (params) {
                    const result = await ArticleCollection.findOne({ _id: new ObjectId(params) });
                    return res.status(200).send(result);
                } else {
                    return res.status(400).send({ error: "Email query parameter is required" });
                }
            } catch (error) {
                res.status(500).send("Failed to find article");
            }
        });
        await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment. You successfully connected to MongoDB!");
    } finally {

    }
}
run().catch(console.dir);

app.get('/', (req, res) => {
    res.send('NewsWeek  is C o o k i n g')
})


app.listen(port, () => {
    console.log(`Example app listening on port ${port}`)
})
